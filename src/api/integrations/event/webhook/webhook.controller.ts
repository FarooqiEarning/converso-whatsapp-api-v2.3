import { EventDto } from '@api/integrations/event/event.dto';
import { PrismaRepository } from '@api/repository/repository.service';
import { WAMonitoringService } from '@api/services/monitor.service';
import { wa } from '@api/types/wa.types';
import { configService, Log, Webhook } from '@config/env.config';
import { Logger } from '@config/logger.config';
import { BadRequestException } from '@exceptions';
import axios from 'axios';
import * as jwt from 'jsonwebtoken';

import { EmitData, EventController, EventControllerInterface } from '../event.controller';

/**
 * Clean Architecture Components for Webhook System
 */

export interface WebhookPayload {
  event: string;
  instanceId: string;
  instanceName: string;
  timestamp: string;
  data: any;
  // Backward compatibility keys:
  instance: string;
  date_time: string;
  sender: string;
  server_url: string;
  [key: string]: any;
}

export class WebhookPayloadBuilder {
  public static build(
    event: string,
    instanceName: string,
    instanceId: string,
    data: any,
    dateTime: string,
    sender: string,
    serverUrl: string,
    extra?: Record<string, any>
  ): WebhookPayload {
    return {
      event,
      instanceId,
      instanceName,
      timestamp: dateTime,
      data,
      // Backward compatibility keys:
      instance: instanceName,
      date_time: dateTime,
      sender,
      server_url: serverUrl,
      ...(extra ?? {}),
    };
  }
}

export class WebhookUrlValidator {
  public static validateAndNormalize(url: string): string {
    if (!url) {
      throw new BadRequestException('Webhook URL cannot be empty');
    }

    // Trim whitespace
    let normalized = url.trim();

    // Normalize duplicate slashes (except after http:// or https://)
    normalized = normalized.replace(/([^:]\/)\/+/g, "$1");

    try {
      const parsed = new URL(normalized);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        throw new BadRequestException('Webhook URL must use HTTP or HTTPS protocol');
      }
    } catch (err: any) {
      if (err instanceof BadRequestException) throw err;
      throw new BadRequestException(`Invalid webhook URL: ${err.message}`);
    }

    return normalized;
  }
}

export class WebhookSignatureGenerator {
  public static generateJwt(authToken: string): string {
    const payload = {
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 600, // 10 min expiration
      app: 'converso-whatsapp-api-v2.3',
      action: 'webhook',
    };
    return jwt.sign(payload, authToken, { algorithm: 'HS256' });
  }
}

export class WebhookHttpSender {
  public static async send(
    url: string,
    payload: WebhookPayload,
    headers: Record<string, string>,
    timeoutMs: number
  ): Promise<void> {
    const httpService = axios.create({
      baseURL: url,
      headers,
      timeout: timeoutMs,
    });
    // Post to base URL directly with no path mutation/concatenation
    await httpService.post('', payload);
  }
}

export class WebhookRetryHandler {
  private static readonly logger = new Logger('WebhookRetryHandler');

  public static async executeWithRetry(
    senderFn: () => Promise<void>,
    url: string,
    origin: string,
    serverUrl: string
  ): Promise<void> {
    const webhookConfig = configService.get<Webhook>('WEBHOOK');
    const maxRetryAttempts = webhookConfig.RETRY?.MAX_ATTEMPTS ?? 10;
    const initialDelay = webhookConfig.RETRY?.INITIAL_DELAY_SECONDS ?? 5;
    const useExponentialBackoff = webhookConfig.RETRY?.USE_EXPONENTIAL_BACKOFF ?? true;
    const maxDelay = webhookConfig.RETRY?.MAX_DELAY_SECONDS ?? 300;
    const jitterFactor = webhookConfig.RETRY?.JITTER_FACTOR ?? 0.2;
    const nonRetryableStatusCodes = webhookConfig.RETRY?.NON_RETRYABLE_STATUS_CODES ?? [400, 401, 403, 404, 422];

    let attempts = 0;

    while (attempts < maxRetryAttempts) {
      try {
        await senderFn();
        if (attempts > 0) {
          this.logger.log({
            local: origin,
            message: `Sucesso no envio após ${attempts + 1} tentativas`,
            url,
          });
        }
        return;
      } catch (error: any) {
        attempts++;
        const isTimeout = error.code === 'ECONNABORTED';

        if (error?.response?.status && nonRetryableStatusCodes.includes(error.response.status)) {
          this.logger.error({
            local: origin,
            message: `Erro não recuperável (${error.response.status}): ${error?.message}. Cancelando retentativas.`,
            statusCode: error?.response?.status,
            url,
            server_url: serverUrl,
          });
          throw error;
        }

        this.logger.error({
          local: origin,
          message: `Tentativa ${attempts}/${maxRetryAttempts} falhou: ${isTimeout ? 'Timeout da requisição' : error?.message}`,
          hostName: error?.hostname,
          syscall: error?.syscall,
          code: error?.code,
          isTimeout,
          statusCode: error?.response?.status,
          error: error?.errno,
          stack: error?.stack,
          name: error?.name,
          url,
          server_url: serverUrl,
        });

        if (attempts === maxRetryAttempts) {
          throw error;
        }

        let nextDelay = initialDelay;
        if (useExponentialBackoff) {
          nextDelay = Math.min(initialDelay * Math.pow(2, attempts - 1), maxDelay);
          const jitter = nextDelay * jitterFactor * (Math.random() * 2 - 1);
          nextDelay = Math.max(initialDelay, nextDelay + jitter);
        }

        this.logger.log({
          local: origin,
          message: `Aguardando ${nextDelay.toFixed(1)} segundos antes da próxima tentativa`,
          url,
        });

        await new Promise((resolve) => setTimeout(resolve, nextDelay * 1000));
      }
    }
  }
}

/**
 * Webhook Controller
 */
export class WebhookController extends EventController implements EventControllerInterface {
  private readonly logger = new Logger('WebhookController');

  constructor(prismaRepository: PrismaRepository, waMonitor: WAMonitoringService) {
    super(prismaRepository, waMonitor, true, 'webhook');
  }

  override async set(instanceName: string, data: EventDto): Promise<wa.LocalWebHook> {
    if (data.webhook?.url) {
      data.webhook.url = WebhookUrlValidator.validateAndNormalize(data.webhook.url);
    }

    if (!data.webhook?.enabled) {
      data.webhook.events = [];
    } else {
      if (0 === data.webhook.events.length) {
        data.webhook.events = EventController.events;
      }
    }

    return this.prisma.webhook.upsert({
      where: {
        instanceId: this.monitor.waInstances[instanceName].instanceId,
      },
      update: {
        enabled: data.webhook?.enabled,
        events: data.webhook?.events,
        url: data.webhook?.url,
        headers: data.webhook?.headers,
        webhookBase64: data.webhook.base64,
        webhookByEvents: data.webhook.byEvents,
      },
      create: {
        enabled: data.webhook?.enabled,
        events: data.webhook?.events,
        instanceId: this.monitor.waInstances[instanceName].instanceId,
        url: data.webhook?.url,
        headers: data.webhook?.headers,
        webhookBase64: data.webhook.base64,
        webhookByEvents: data.webhook.byEvents,
      },
    });
  }

  public async emit({
    instanceName,
    origin,
    event,
    data,
    serverUrl,
    dateTime,
    sender,
    apiKey,
    local,
    integration,
    extra,
  }: EmitData): Promise<void> {
    if (integration && !integration.includes('webhook')) {
      return;
    }

    const instance = (await this.get(instanceName)) as wa.LocalWebHook;
    const webhookConfig = configService.get<Webhook>('WEBHOOK');
    const webhookLocal = instance?.events;
    const webhookHeaders = { ...((instance?.headers as Record<string, string>) || {}) };

    if (webhookHeaders && 'jwt_key' in webhookHeaders) {
      const jwtKey = webhookHeaders['jwt_key'];
      const jwtToken = WebhookSignatureGenerator.generateJwt(jwtKey);
      webhookHeaders['Authorization'] = `Bearer ${jwtToken}`;
      delete webhookHeaders['jwt_key'];
    }

    const we = event.replace(/[.-]/gm, '_').toUpperCase();
    const enabledLog = configService.get<Log>('LOG').LEVEL.includes('WEBHOOKS');
    const regex = /^(https?:\/\/)/;
    const instanceId = (instance as any)?.instanceId || this.monitor.waInstances[instanceName]?.instanceId || '';
    // Build payload including both the new and backward compatibility keys
    const webhookData = WebhookPayloadBuilder.build(
      event,
      instanceName,
      instanceId,
      data,
      dateTime,
      sender,
      serverUrl,
      extra
    );

    // 1. Local Webhook dispatch (Strictly uses the exact configured URL as destination)
    if (local && instance?.enabled && instance?.url) {
      if (Array.isArray(webhookLocal) && webhookLocal.includes(we)) {
        const baseURL = instance.url;

        if (enabledLog) {
          this.logger.log({
            local: `${origin}.sendData-Webhook`,
            url: baseURL,
            ...webhookData,
          });
        }

        try {
          if (regex.test(baseURL)) {
            const timeoutMs = webhookConfig.REQUEST?.TIMEOUT_MS ?? 30000;
            const sendFn = () => WebhookHttpSender.send(baseURL, webhookData, webhookHeaders, timeoutMs);
            await WebhookRetryHandler.executeWithRetry(
              sendFn,
              baseURL,
              `${origin}.sendData-Webhook`,
              serverUrl
            );
          }
        } catch (error: any) {
          this.logger.error({
            local: `${origin}.sendData-Webhook`,
            message: `Todas as tentativas falharam: ${error?.message}`,
            hostName: error?.hostname,
            syscall: error?.syscall,
            code: error?.code,
            error: error?.errno,
            stack: error?.stack,
            name: error?.name,
            url: baseURL,
            server_url: serverUrl,
          });
        }
      }
    }

    // 2. Global Webhook dispatch (Strictly uses the exact configured URL as destination)
    if (webhookConfig.GLOBAL?.ENABLED && webhookConfig.GLOBAL?.URL) {
      if (webhookConfig.EVENTS[we]) {
        const globalURL = webhookConfig.GLOBAL.URL;

        if (enabledLog) {
          this.logger.log({
            local: `${origin}.sendData-Webhook-Global`,
            url: globalURL,
            ...webhookData,
          });
        }

        try {
          if (regex.test(globalURL)) {
            const timeoutMs = webhookConfig.REQUEST?.TIMEOUT_MS ?? 30000;
            const sendFn = () => WebhookHttpSender.send(globalURL, webhookData, {}, timeoutMs);
            await WebhookRetryHandler.executeWithRetry(
              sendFn,
              globalURL,
              `${origin}.sendData-Webhook-Global`,
              serverUrl
            );
          }
        } catch (error: any) {
          this.logger.error({
            local: `${origin}.sendData-Webhook-Global`,
            message: `Todas as tentativas falharam: ${error?.message}`,
            hostName: error?.hostname,
            syscall: error?.syscall,
            code: error?.code,
            error: error?.errno,
            stack: error?.stack,
            name: error?.name,
            url: globalURL,
            server_url: serverUrl,
          });
        }
      }
    }
  }
}
