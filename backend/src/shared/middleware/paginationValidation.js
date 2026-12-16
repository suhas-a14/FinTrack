import { query } from 'express-validator';

export const paginationRules = [
  query('page').optional().isInt({ min: 1, max: 10_000_000 }).withMessage('page must be a positive integer'),
  query('limit').optional().isInt({ min: 1 }).withMessage('limit must be a positive integer')
];
