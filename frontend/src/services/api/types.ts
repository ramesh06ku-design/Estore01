export interface ApiSuccess<T> {
  success: true;
  data: T;
}

export interface ApiMessage {
  success: true;
  message: string;
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId?: string;
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
  token?: string;
  body?: unknown;
}
