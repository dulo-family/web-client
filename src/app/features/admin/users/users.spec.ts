import { EDITOR } from '../../../../testing/users';
import { levelOf, userLevel } from './users';

describe('access levels', () => {
  it('are the highest level among roles', () => {
    expect(levelOf(['viewer', 'editor', 'contributor'])).toBe(2);
    expect(levelOf(['admin'])).toBe(3);
    expect(levelOf(['someone-made-this-up'])).toBe(-1);
    expect(levelOf([])).toBe(-1);
  });

  it('count roles from the identity provider and by hand', () => {
    expect(userLevel(EDITOR)).toBe('editor');
    expect(userLevel({ ...EDITOR, claimRoles: ['admin'] })).toBe('admin');
    expect(userLevel({ ...EDITOR, claimRoles: [], manualRoles: [] })).toBe('none');
  });
});
