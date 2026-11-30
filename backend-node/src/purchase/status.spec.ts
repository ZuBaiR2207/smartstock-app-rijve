import { canTransitionTo, prettyStatus } from './status';
import type { PurchaseOrderStatus } from '../db/database';

const ALL: PurchaseOrderStatus[] = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'SENT',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'CANCELLED',
];

describe('canTransitionTo', () => {
  it('lets a draft be submitted, approved directly or cancelled', () => {
    expect(canTransitionTo('DRAFT', 'PENDING_APPROVAL')).toBe(true);
    expect(canTransitionTo('DRAFT', 'APPROVED')).toBe(true);
    expect(canTransitionTo('DRAFT', 'CANCELLED')).toBe(true);
  });

  it('keeps the approval path: pending can only be approved or cancelled', () => {
    expect(canTransitionTo('PENDING_APPROVAL', 'APPROVED')).toBe(true);
    expect(canTransitionTo('PENDING_APPROVAL', 'CANCELLED')).toBe(true);
    expect(canTransitionTo('PENDING_APPROVAL', 'SENT')).toBe(false);
  });

  it('only sends an approved order', () => {
    expect(canTransitionTo('APPROVED', 'SENT')).toBe(true);
    expect(canTransitionTo('APPROVED', 'RECEIVED')).toBe(false);
  });

  it('receives a sent order fully or in parts, and can still cancel it', () => {
    expect(canTransitionTo('SENT', 'PARTIALLY_RECEIVED')).toBe(true);
    expect(canTransitionTo('SENT', 'RECEIVED')).toBe(true);
    expect(canTransitionTo('SENT', 'CANCELLED')).toBe(true);
  });

  it('keeps receiving a partial order until it is complete', () => {
    expect(canTransitionTo('PARTIALLY_RECEIVED', 'PARTIALLY_RECEIVED')).toBe(true);
    expect(canTransitionTo('PARTIALLY_RECEIVED', 'RECEIVED')).toBe(true);
    expect(canTransitionTo('PARTIALLY_RECEIVED', 'SENT')).toBe(false);
  });

  it('treats received and cancelled as terminal', () => {
    for (const next of ALL) {
      expect(canTransitionTo('RECEIVED', next)).toBe(false);
      expect(canTransitionTo('CANCELLED', next)).toBe(false);
    }
  });

  it('never skips the draft to receive stock', () => {
    expect(canTransitionTo('DRAFT', 'RECEIVED')).toBe(false);
    expect(canTransitionTo('DRAFT', 'PARTIALLY_RECEIVED')).toBe(false);
    expect(canTransitionTo('DRAFT', 'SENT')).toBe(false);
  });
});

describe('prettyStatus', () => {
  it('writes the status the way the Java messages do', () => {
    expect(prettyStatus('PARTIALLY_RECEIVED')).toBe('partially received');
    expect(prettyStatus('DRAFT')).toBe('draft');
  });
});
