export class PolymarketUSError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PolymarketUSError';
  }
}

interface APIErrorResponse {
  status: number;
  body: unknown;
  rawBody: string;
  headers: Headers;
}

export class APIError extends PolymarketUSError {
  readonly status: number;
  readonly httpStatus?: number;
  readonly code?: string;
  readonly body?: unknown;
  readonly rawBody?: string;
  readonly headers?: Headers;

  constructor(
    status: number,
    message: string,
    code?: string,
    response?: APIErrorResponse,
  ) {
    super(message);
    this.name = 'APIError';
    this.status = status;
    this.httpStatus = response?.status;
    this.code = code;
    this.body = response?.body;
    this.rawBody = response?.rawBody;
    this.headers = response?.headers;
  }
}

export class AuthenticationError extends APIError {
  constructor(
    message: string = 'Authentication failed',
    response?: APIErrorResponse,
  ) {
    super(401, message, 'authentication_error', response);
    this.name = 'AuthenticationError';
  }
}

export class BadRequestError extends APIError {
  constructor(message: string = 'Bad request', response?: APIErrorResponse) {
    super(400, message, 'bad_request', response);
    this.name = 'BadRequestError';
  }
}

export class NotFoundError extends APIError {
  constructor(
    message: string = 'Resource not found',
    response?: APIErrorResponse,
  ) {
    super(404, message, 'not_found', response);
    this.name = 'NotFoundError';
  }
}

export class RateLimitError extends APIError {
  constructor(
    message: string = 'Rate limit exceeded',
    response?: APIErrorResponse,
  ) {
    super(429, message, 'rate_limit_exceeded', response);
    this.name = 'RateLimitError';
  }
}

export class InternalServerError extends APIError {
  constructor(
    message: string = 'Internal server error',
    response?: APIErrorResponse,
  ) {
    super(500, message, 'internal_server_error', response);
    this.name = 'InternalServerError';
  }
}

export class WebSocketError extends PolymarketUSError {
  readonly requestId?: string;
  readonly subscriptionType?: string;

  constructor(message: string, requestId?: string, subscriptionType?: string) {
    super(message);
    this.name = 'WebSocketError';
    this.requestId = requestId;
    this.subscriptionType = subscriptionType;
  }
}
