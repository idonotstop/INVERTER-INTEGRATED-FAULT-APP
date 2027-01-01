// 기종별 검색을 한곳으로 모은다. 묶음 이름: std, crane (ACS800의 두 프로그램), g100, md290. Node에서도 시험할 수 있다.
(function (root) {
  'use strict';
  const acs = root.ManualACS, gm = root.ManualGM;
  root.Manual = {
    pools: { ...acs.pools, ...gm.pools },
    byId: new Map([...acs.byId, ...gm.byId]),
    rank: (key, query) => (acs.pools[key] ? acs.rank(acs.pools[key], query) : gm.rank(key, query)),
    sure: acs.sure,
    errNumber: gm.errNumber,
    modelOf: (e) => (e.set === 'g100' || e.set === 'md290' ? e.set : 'acs800'),
  };
})(globalThis);
