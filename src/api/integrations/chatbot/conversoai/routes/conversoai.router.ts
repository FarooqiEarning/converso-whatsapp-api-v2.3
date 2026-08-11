import { RouterBroker } from '@api/abstract/abstract.router';
import { IgnoreJidDto } from '@api/dto/chatbot.dto';
import { InstanceDto } from '@api/dto/instance.dto';
import { HttpStatus } from '@api/routes/index.router';
import { conversoAiController } from '@api/server.module';
import { instanceSchema } from '@validate/instance.schema';
import { RequestHandler, Router } from 'express';

import { ConversoAiDto, ConversoAiSettingDto } from '../dto/conversoai.dto';
import {
  conversoaiIgnoreJidSchema,
  conversoaiSchema,
  conversoaiSettingSchema,
  conversoaiStatusSchema,
} from '../validate/conversoai.schema';

export class ConversoAiRouter extends RouterBroker {
  constructor(...guards: RequestHandler[]) {
    super();
    this.router
      .post(this.routerPath('create'), ...guards, async (req, res) => {
        const response = await this.dataValidate<ConversoAiDto>({
          request: req,
          schema: conversoaiSchema,
          ClassRef: ConversoAiDto,
          execute: (instance, data) => conversoAiController.createBot(instance, data),
        });

        res.status(HttpStatus.CREATED).json(response);
      })
      .get(this.routerPath('find'), ...guards, async (req, res) => {
        const response = await this.dataValidate<InstanceDto>({
          request: req,
          schema: instanceSchema,
          ClassRef: InstanceDto,
          execute: (instance) => conversoAiController.findBot(instance),
        });

        res.status(HttpStatus.OK).json(response);
      })
      .get(this.routerPath('fetch/:conversoaiId'), ...guards, async (req, res) => {
        const response = await this.dataValidate<InstanceDto>({
          request: req,
          schema: instanceSchema,
          ClassRef: InstanceDto,
          execute: (instance) => conversoAiController.fetchBot(instance, req.params.conversoaiId),
        });

        res.status(HttpStatus.OK).json(response);
      })
      .put(this.routerPath('update/:conversoaiId'), ...guards, async (req, res) => {
        const response = await this.dataValidate<ConversoAiDto>({
          request: req,
          schema: conversoaiSchema,
          ClassRef: ConversoAiDto,
          execute: (instance, data) => conversoAiController.updateBot(instance, req.params.conversoaiId, data),
        });

        res.status(HttpStatus.OK).json(response);
      })
      .delete(this.routerPath('delete/:conversoaiId'), ...guards, async (req, res) => {
        const response = await this.dataValidate<InstanceDto>({
          request: req,
          schema: instanceSchema,
          ClassRef: InstanceDto,
          execute: (instance) => conversoAiController.deleteBot(instance, req.params.conversoaiId),
        });

        res.status(HttpStatus.OK).json(response);
      })
      .post(this.routerPath('settings'), ...guards, async (req, res) => {
        const response = await this.dataValidate<ConversoAiSettingDto>({
          request: req,
          schema: conversoaiSettingSchema,
          ClassRef: ConversoAiSettingDto,
          execute: (instance, data) => conversoAiController.settings(instance, data),
        });

        res.status(HttpStatus.OK).json(response);
      })
      .get(this.routerPath('fetchSettings'), ...guards, async (req, res) => {
        const response = await this.dataValidate<InstanceDto>({
          request: req,
          schema: instanceSchema,
          ClassRef: InstanceDto,
          execute: (instance) => conversoAiController.fetchSettings(instance),
        });

        res.status(HttpStatus.OK).json(response);
      })
      .post(this.routerPath('changeStatus'), ...guards, async (req, res) => {
        const response = await this.dataValidate<InstanceDto>({
          request: req,
          schema: conversoaiStatusSchema,
          ClassRef: InstanceDto,
          execute: (instance, data) => conversoAiController.changeStatus(instance, data),
        });

        res.status(HttpStatus.OK).json(response);
      })
      .get(this.routerPath('fetchSessions/:conversoaiId'), ...guards, async (req, res) => {
        const response = await this.dataValidate<InstanceDto>({
          request: req,
          schema: instanceSchema,
          ClassRef: InstanceDto,
          execute: (instance) => conversoAiController.fetchSessions(instance, req.params.conversoaiId),
        });

        res.status(HttpStatus.OK).json(response);
      })
      .post(this.routerPath('ignoreJid'), ...guards, async (req, res) => {
        const response = await this.dataValidate<IgnoreJidDto>({
          request: req,
          schema: conversoaiIgnoreJidSchema,
          ClassRef: IgnoreJidDto,
          execute: (instance, data) => conversoAiController.ignoreJid(instance, data),
        });

        res.status(HttpStatus.OK).json(response);
      });
  }

  public readonly router: Router = Router();
}
