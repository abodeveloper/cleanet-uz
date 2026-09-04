import {
  disputeChargesEmployee,
  HandoverDisputeReason,
  isDigitalPaymentMethod,
} from './handover-dispute';
import { PaymentMethod } from '../enums';

describe('handover-dispute', () => {
  it('fraud and other charge the employee', () => {
    expect(disputeChargesEmployee(HandoverDisputeReason.FRAUD)).toBe(true);
    expect(disputeChargesEmployee(HandoverDisputeReason.OTHER)).toBe(true);
  });

  it('underpaid and wrong_entry go to customer debt', () => {
    expect(disputeChargesEmployee(HandoverDisputeReason.UNDERPAID)).toBe(
      false,
    );
    expect(disputeChargesEmployee(HandoverDisputeReason.WRONG_ENTRY)).toBe(
      false,
    );
  });

  it('click and terminal are digital', () => {
    expect(isDigitalPaymentMethod(PaymentMethod.CLICK)).toBe(true);
    expect(isDigitalPaymentMethod(PaymentMethod.TERMINAL)).toBe(true);
    expect(isDigitalPaymentMethod(PaymentMethod.CASH)).toBe(false);
  });
});
