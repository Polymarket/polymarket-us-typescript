import {
  APIError,
  AuthenticationError,
  BadRequestError,
  InternalServerError,
  NotFoundError,
  PolymarketUS,
  RateLimitError,
} from '../src';

const mockFetch = jest.fn();
global.fetch = mockFetch as jest.Mock;

describe('HTTP Error Handling', () => {
  let client: PolymarketUS;

  beforeEach(() => {
    mockFetch.mockReset();
    client = new PolymarketUS();
  });

  describe('JSON error responses', () => {
    test('should parse JSON error with message field', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Invalid parameter' }), {
          status: 400,
        }),
      );

      await expect(client.events.list()).rejects.toThrow(BadRequestError);
    });

    test('should include message from JSON response', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Invalid parameter' }), {
          status: 400,
        }),
      );

      try {
        await client.events.list();
      } catch (error) {
        expect(error).toBeInstanceOf(BadRequestError);
        expect((error as BadRequestError).message).toBe('Invalid parameter');
      }
    });

    test('should parse JSON error with error field', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Something went wrong' }), {
          status: 500,
        }),
      );

      await expect(client.events.list()).rejects.toThrow(InternalServerError);
    });
  });

  describe('Cancel-all failure details', () => {
    test.each([
      [429, RateLimitError, 'rate_limit_exceeded', 'CANCEL_REJECTED', 8],
      [429, RateLimitError, 'rate_limit_exceeded', 'CANCEL_OUTCOME_UNKNOWN', 8],
      [
        503,
        InternalServerError,
        'internal_server_error',
        'CANCEL_OUTCOME_UNKNOWN',
        14,
      ],
      [
        504,
        InternalServerError,
        'internal_server_error',
        'CANCEL_OUTCOME_UNKNOWN',
        4,
      ],
      [409, APIError, undefined, 'CANCEL_OUTCOME_UNKNOWN', 10],
    ])('preserves the %s response and existing error class', async (status, ErrorType, code, reason, bodyCode) => {
      const body = {
        code: bodyCode,
        message: 'Cancellation did not complete',
        details: [
          {
            '@type': 'type.googleapis.com/google.rpc.ErrorInfo',
            domain: 'orders',
            reason,
          },
        ],
        failedOrderIds: ['order-1', 'order-2'],
      };
      const rawBody = JSON.stringify(body);
      const response = new Response(rawBody, {
        status,
        headers: {
          'Retry-After': '30',
          'RateLimit-Limit': '5',
          'RateLimit-Remaining': '0',
          'RateLimit-Reset': '5',
        },
      });
      mockFetch.mockResolvedValueOnce(response);
      const authenticated = new PolymarketUS({
        keyId: 'test-key-id',
        secretKey: 'nWGxne/9WmC6hEr0kuwsxERJxWl7MmkZcDusAxyuf2A=',
      });

      const error = await authenticated.orders
        .cancelAll()
        .catch((failure: unknown) => failure);
      expect(error).toBeInstanceOf(ErrorType);
      expect(error).toBeInstanceOf(APIError);
      const apiError = error as APIError;
      expect(apiError.status).toBe(status >= 500 ? 500 : status);
      expect(apiError.httpStatus).toBe(status);
      expect(apiError.code).toBe(code);
      expect(apiError.message).toBe(body.message);
      expect(apiError.body).toEqual(body);
      expect(apiError.rawBody).toBe(rawBody);
      expect(apiError.headers?.get('retry-after')).toBe('30');
      expect(apiError.headers?.get('ratelimit-limit')).toBe('5');
      expect(apiError.headers?.get('RateLimit-Remaining')).toBe('0');
      expect(apiError.headers?.get('RateLimit-Reset')).toBe('5');
      expect(mockFetch).toHaveBeenCalledTimes(1);
    });

    test.each([
      'upstream unavailable',
      '<html>Bad Gateway</html>',
      '',
    ])('preserves non-JSON body %j and headers', async (rawBody) => {
      const response = new Response(rawBody, {
        status: 502,
        statusText: 'Bad Gateway',
        headers: { 'Retry-After': '15' },
      });
      mockFetch.mockResolvedValueOnce(response);

      const error = await client.events
        .list()
        .catch((failure: unknown) => failure);
      expect(error).toBeInstanceOf(InternalServerError);
      const apiError = error as APIError;
      expect(apiError.status).toBe(500);
      expect(apiError.httpStatus).toBe(502);
      expect(apiError.message).toBe(rawBody || 'Bad Gateway');
      expect(apiError.rawBody).toBe(rawBody);
      expect(apiError.body).toBeUndefined();
      expect(apiError.headers?.get('Retry-After')).toBe('15');
    });
  });

  describe('Non-JSON error responses', () => {
    test('should handle plain text error response', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response('Bad Gateway', {
          status: 502,
          statusText: 'Bad Gateway',
          headers: { 'Content-Type': 'text/plain' },
        }),
      );

      await expect(client.events.list()).rejects.toThrow(APIError);
    });

    test('should handle HTML error response', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response('<html><body>503 Service Unavailable</body></html>', {
          status: 503,
          statusText: 'Service Unavailable',
          headers: { 'Content-Type': 'text/html' },
        }),
      );

      await expect(client.events.list()).rejects.toThrow(APIError);
    });

    test('should handle empty error response with statusText', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(null, {
          status: 500,
          statusText: 'Internal Server Error',
        }),
      );

      await expect(client.events.list()).rejects.toThrow(InternalServerError);
    });
  });

  describe('Status code mapping', () => {
    test('should throw BadRequestError for 400', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Bad request' }), {
          status: 400,
        }),
      );

      await expect(client.events.list()).rejects.toThrow(BadRequestError);
    });

    test('should throw AuthenticationError for 401', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Unauthorized' }), {
          status: 401,
        }),
      );

      await expect(client.events.list()).rejects.toThrow(AuthenticationError);
    });

    test('should throw NotFoundError for 404', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Not found' }), { status: 404 }),
      );

      await expect(client.events.list()).rejects.toThrow(NotFoundError);
    });

    test('should throw RateLimitError for 429', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Too many requests' }), {
          status: 429,
        }),
      );

      await expect(client.events.list()).rejects.toThrow(RateLimitError);
    });

    test('should throw InternalServerError for 500', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Server error' }), {
          status: 500,
        }),
      );

      await expect(client.events.list()).rejects.toThrow(InternalServerError);
    });

    test('should throw generic APIError for other status codes', async () => {
      mockFetch.mockResolvedValueOnce(
        new Response(JSON.stringify({ message: 'Conflict' }), { status: 409 }),
      );

      await expect(client.events.list()).rejects.toThrow(APIError);
    });
  });

  describe('Timeout handling', () => {
    test('should throw APIError on timeout', async () => {
      const client = new PolymarketUS({ timeout: 50 });

      mockFetch.mockImplementationOnce(
        () =>
          new Promise((_resolve, reject) => {
            setTimeout(() => {
              const error = new Error('The operation was aborted');
              error.name = 'AbortError';
              reject(error);
            }, 100);
          }),
      );

      try {
        await client.events.list();
        fail('Expected error to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(APIError);
        expect((error as APIError).status).toBe(408);
        expect((error as APIError).httpStatus).toBeUndefined();
      }
    });

    test('should succeed within timeout', async () => {
      const client = new PolymarketUS({ timeout: 200 });

      mockFetch.mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            setTimeout(
              () =>
                resolve(
                  new Response(JSON.stringify({ events: [] }), { status: 200 }),
                ),
              50,
            );
          }),
      );

      const response = await client.events.list();
      expect(response.events).toBeDefined();
    });
  });

  describe('Network errors', () => {
    test('should wrap network errors in APIError', async () => {
      mockFetch.mockRejectedValueOnce(new Error('Network request failed'));

      try {
        await client.events.list();
        fail('Expected error to be thrown');
      } catch (error) {
        expect(error).toBeInstanceOf(APIError);
        expect((error as APIError).message).toBe('Network request failed');
      }
    });

    test('should handle DNS resolution errors', async () => {
      mockFetch.mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND'));

      await expect(client.events.list()).rejects.toThrow(APIError);
    });
  });
});
