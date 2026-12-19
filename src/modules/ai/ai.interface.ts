export interface IChatHistoryMessage {
  role: 'user' | 'model';
  text: string;
}

export interface IAiChatPayload {
  message: string;
  history?: IChatHistoryMessage[];
}

export interface ISafeListingContext {
  id: string;
  title: string;
  price: number;
  condition: string;
  location: string;
  category: string;
  description: string;
  isFeatured: boolean;
  views: number;
}
