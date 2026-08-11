import { InstanceDto } from '@api/dto/instance.dto';
import { ConversoAiDto } from '@api/integrations/chatbot/conversoai/dto/conversoai.dto';
import { ConversoAiService } from '@api/integrations/chatbot/conversoai/services/conversoai.service';
import { PrismaRepository } from '@api/repository/repository.service';
import { WAMonitoringService } from '@api/services/monitor.service';
import { configService, Conversoai } from '@config/env.config';
import { Logger } from '@config/logger.config';
import { BadRequestException } from '@exceptions';
import { ConversoAi as ConversoAiModel, IntegrationSession } from '@prisma/client';

import { BaseChatbotController } from '../../base-chatbot.controller';

export class ConversoAiController extends BaseChatbotController<ConversoAiModel, ConversoAiDto> {
  constructor(
    private readonly conversoAiService: ConversoAiService,
    prismaRepository: PrismaRepository,
    waMonitor: WAMonitoringService,
  ) {
    super(prismaRepository, waMonitor);

    this.botRepository = this.prismaRepository.conversoAi;
    this.settingsRepository = this.prismaRepository.conversoAiSetting;
    this.sessionRepository = this.prismaRepository.integrationSession;
  }

  public readonly logger = new Logger('ConversoAiController');
  protected readonly integrationName = 'ConversoAi';

  integrationEnabled = configService.get<Conversoai>('CONVERSOAI').ENABLED;
  botRepository: any;
  settingsRepository: any;
  sessionRepository: any;
  userMessageDebounce: { [key: string]: { message: string; timeoutId: NodeJS.Timeout } } = {};

  protected getFallbackBotId(settings: any): string | undefined {
    return settings?.conversoaiIdFallback;
  }

  protected getFallbackFieldName(): string {
    return 'conversoaiIdFallback';
  }

  protected getIntegrationType(): string {
    return 'conversoai';
  }

  protected getAdditionalBotData(data: ConversoAiDto): Record<string, any> {
    return {
      agentUrl: data.agentUrl,
      apiKey: data.apiKey,
    };
  }

  // Implementation for bot-specific updates
  protected getAdditionalUpdateFields(data: ConversoAiDto): Record<string, any> {
    return {
      agentUrl: data.agentUrl,
      apiKey: data.apiKey,
    };
  }

  // Implementation for bot-specific duplicate validation on update
  protected async validateNoDuplicatesOnUpdate(botId: string, instanceId: string, data: ConversoAiDto): Promise<void> {
    const checkDuplicate = await this.botRepository.findFirst({
      where: {
        id: {
          not: botId,
        },
        instanceId: instanceId,
        agentUrl: data.agentUrl,
        apiKey: data.apiKey,
      },
    });

    if (checkDuplicate) {
      throw new Error('ConversoAi already exists');
    }
  }

  // Override createBot to add ConversoAi-specific validation
  public async createBot(instance: InstanceDto, data: ConversoAiDto) {
    if (!this.integrationEnabled) throw new BadRequestException('ConversoAi is disabled');

    const instanceId = await this.prismaRepository.instance
      .findFirst({
        where: {
          name: instance.instanceName,
        },
      })
      .then((instance) => instance.id);

    // ConversoAi-specific duplicate check
    const checkDuplicate = await this.botRepository.findFirst({
      where: {
        instanceId: instanceId,
        agentUrl: data.agentUrl,
        apiKey: data.apiKey,
      },
    });

    if (checkDuplicate) {
      throw new Error('ConversoAi already exists');
    }

    // Let the base class handle the rest
    return super.createBot(instance, data);
  }

  // Process Conversoai-specific bot logic
  protected async processBot(
    instance: any,
    remoteJid: string,
    bot: ConversoAiModel,
    session: IntegrationSession,
    settings: any,
    content: string,
    pushName?: string,
    msg?: any,
  ) {
    await this.conversoAiService.process(instance, remoteJid, bot, session, settings, content, pushName, msg);
  }
}
