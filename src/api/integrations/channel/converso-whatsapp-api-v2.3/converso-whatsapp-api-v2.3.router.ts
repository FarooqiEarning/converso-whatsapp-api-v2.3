import { RouterBroker } from '@api/abstract/abstract.router';
import { conversoController } from '@api/server.module';
import { ConfigService } from '@config/env.config';
import { Router } from 'express';

export class ConversoRouter extends RouterBroker {
  constructor(readonly configService: ConfigService) {
    super();
    this.router.post(this.routerPath('webhook/converso', false), async (req, res) => {
      const { body } = req;
      const response = await conversoController.receiveWebhook(body);

      return res.status(200).json(response);
    });
  }

  public readonly router: Router = Router();
}
