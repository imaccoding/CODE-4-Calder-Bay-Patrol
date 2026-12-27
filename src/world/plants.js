// What grows where: weights by place and part of the country, trunk thickness and spread of every kind
const T = {
  /* along the footways */ street: { all: [['ficus', 4], ['gold', 1.3], ['flame', .7], ['mango', .5], ['palm', .5]], south: [['ficus', 3], ['palm', 2], ['flame', 1], ['gold', .7]], north: [['ficus', 3.4], ['gold', 1.6], ['flame', 1], ['mango', .4]] },
  /* avenues of the big towns */ avenue: { all: [['ficus', 3.4], ['royal', 2.6], ['gold', 1.2], ['flame', .5]], south: [['royal', 3], ['palm', 2], ['ficus', 2.4], ['flame', .8]] },
  park: { all: [['rain', 2.6], ['ficus', 2.6], ['flame', 1], ['gold', 1], ['palm', 1.3], ['mango', .9], ['plum', .5], ['bamboo', .35]], south: [['palm', 4], ['ficus', 2], ['rain', 1.6], ['flame', .9], ['plum', .7], ['banana', .4]], north: [['rain', 2.6], ['ficus', 2.4], ['gold', 1.2], ['bamboo', .9], ['flame', .8], ['mango', .6], ['pine', .5]] },
  /* behind the walls of the houses */ yard: { all: [['mango', 3], ['banana', 2.6], ['palm', 1.6], ['plum', 1.1], ['ficus', .7], ['gold', .4], ['bamboo', .25]], south: [['palm', 3.4], ['banana', 2.4], ['mango', 1.6], ['plum', 1.4]], isan: [['mango', 3.2], ['banana', 2.4], ['ficus', .9], ['plum', .8], ['bamboo', .6], ['palm', .7]] },
  shore: { all: [['palm', 3], ['casua', 1.3]], south: [['palm', 4], ['casua', .6]] },
  /* open country */ land: { central: [['toddy', 2.4], ['palm', 1.6], ['rain', 1.3], ['banana', 1.2], ['mango', 1], ['bamboo', .7], ['bush', 2.4]], south: [['palm', 6], ['ficus', 1.6], ['banana', .9], ['rain', .8], ['bush', 1.5]], north: [['ficus', 2.6], ['rain', 1.8], ['bamboo', 1.3], ['mango', 1], ['banana', .7], ['bush', 2]], isan: [['rain', 1.6], ['ficus', 1.4], ['toddy', 1], ['mango', .8], ['bamboo', .8], ['bush', 3]] },
  /* edge of a town */ edge: { all: [['ficus', 2.6], ['rain', 1.5], ['banana', 1.7], ['mango', 1.6], ['palm', 1.6], ['bamboo', .7], ['bush', 3]], south: [['palm', 4], ['ficus', 2.2], ['banana', 1.6], ['mango', 1], ['bush', 2.4]] },
  /* hills */ wood: { all: [['ficus', 5], ['rain', 2.2], ['bamboo', 1.5]], south: [['ficus', 6], ['rain', 2], ['palm', 1.2], ['banana', .7]], north: [['ficus', 4.4], ['pine', 3], ['rain', 1.4], ['bamboo', 1.4]] },
};
/** a kind for this place */
export const plant = (R, where, zone) => R.weighted(T[where][zone] || T[where].all);
/** radius of the trunk, for things that run into it; nothing for shrubs */
export const TRUNK = { rain: .42, ficus: .22, mango: .24, flame: .26, gold: .18, plum: .16, pine: .24, casua: .2, palm: .2, royal: .26, toddy: .34, banana: .3, bamboo: .7 };
/** room its crown wants */
export const ROOM = { rain: 5.6, flame: 3.6, mango: 2.6, bamboo: 2.4, ficus: 2.3 };
export const kindOf = k => k.replace(/\d$/, '');
