import {
  IsEmail,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';

export class RequestPayoutDto {
  @IsInt()
  @Min(1)
  amountKes: number;

  /** Optional: defaults to the phone number on the worker's profile. */
  @IsOptional()
  @IsString()
  @MaxLength(20)
  phone?: string;
}

/** Used by POST /payouts/initialize to start the activation-fee payment. */
export class InitializePaymentDto {
  @IsEmail()
  email: string;
}

export class MarkPaidDto {
  @IsString()
  @Matches(/^[A-Z0-9]{8,15}$/, { message: 'Enter the M-Pesa receipt code' })
  mpesaReceipt: string;
}

export class RejectPayoutDto {
  @IsString()
  @MaxLength(255)
  reason: string;
}
