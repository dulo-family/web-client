import { ifMatch } from './if-match';

describe('ifMatch', () => {
  it('quotes the version as an ETag', () => {
    expect(ifMatch(3).get('If-Match')).toBe('"3"');
  });
});
