import { BaseChatbotDto, BaseChatbotSettingDto } from '../../base-chatbot.dto';

export class ConversoBotDto extends BaseChatbotDto {
  apiUrl: string;
  apiKey: string;
}

export class ConversoBotSettingDto extends BaseChatbotSettingDto {
  botIdFallback?: string;
}
