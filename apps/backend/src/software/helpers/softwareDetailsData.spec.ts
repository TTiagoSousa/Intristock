import { softwareDetailsData } from './softwareDetailsData';

describe('softwareDetailsData', () => {
  it('só leva os campos que vieram', () => {
    expect(softwareDetailsData({ status: 'live' })).toEqual({
      status: 'live',
    });
  });

  it('os textos vazios passam a nulo e as datas a meia-noite UTC', () => {
    expect(
      softwareDetailsData({
        tagline: '  ',
        license: ' MIT ',
        website: '',
        startedAt: '2026-03-01',
        launchedAt: null,
      }),
    ).toEqual({
      tagline: null,
      license: 'MIT',
      website: null,
      startedAt: new Date('2026-03-01T00:00:00Z'),
      launchedAt: null,
    });
  });

  it('as tecnologias sem repetidas', () => {
    expect(softwareDetailsData({ techStack: ['React', 'react'] })).toEqual({
      techStack: ['React'],
    });
  });
});
