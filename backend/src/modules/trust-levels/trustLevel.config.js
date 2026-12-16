export const TRUST_LEVELS = Object.freeze({ Bronze: Object.freeze({ creditLimit: 5000, repaymentDays: 7 }), Silver: Object.freeze({ creditLimit: 7500, repaymentDays: 30 }), Gold: Object.freeze({ creditLimit: 10000, repaymentDays: 60 }) });
export const TRUST_LEVEL_NAMES = Object.freeze(Object.keys(TRUST_LEVELS));
