import { toJsonSchema } from './json-schema';

describe('toJsonSchema (Gemini → Claude)', () => {
  it('turlarni kichik harfga o‘giradi va obyektni yopadi', () => {
    expect(
      toJsonSchema({
        type: 'OBJECT',
        properties: {
          needsData: { type: 'BOOLEAN' },
          tools: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: { name: { type: 'STRING', enum: ['a', 'b'] } },
              required: ['name'],
            },
          },
        },
        required: ['needsData', 'tools'],
      }),
    ).toEqual({
      type: 'object',
      additionalProperties: false,
      properties: {
        needsData: { type: 'boolean' },
        tools: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            properties: { name: { type: 'string', enum: ['a', 'b'] } },
            required: ['name'],
          },
        },
      },
      required: ['needsData', 'tools'],
    });
  });

  it('bo‘sh enum tashlanadi (yaroqsiz sxema bo‘lmasin)', () => {
    expect(toJsonSchema({ type: 'STRING', enum: [] })).toEqual({
      type: 'string',
    });
  });

  it('xususiyatsiz obyekt ham yopiq', () => {
    expect(toJsonSchema({ type: 'OBJECT' })).toEqual({
      type: 'object',
      additionalProperties: false,
      properties: {},
    });
  });
});
