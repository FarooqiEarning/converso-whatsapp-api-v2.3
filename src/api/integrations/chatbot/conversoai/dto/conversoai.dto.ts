import { BaseChatbotDto, BaseChatbotSettingDto } from '../../base-chatbot.dto';

export class ConversoAiDto extends BaseChatbotDto {
  agentUrl?: string;
  apiKey?: string;
}

export class ConversoAiSettingDto extends BaseChatbotSettingDto {
  conversoaiIdFallback?: string;
}
