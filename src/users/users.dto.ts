import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class ForgotPasswordDto {
  @IsEmail()
  @MaxLength(255)
  email: string;
}

export class ResetPasswordDto {
  @IsEmail()
  @MaxLength(255)
  email: string;

  @Matches(/^\d{6}$/, { message: 'otp must be the 6-digit code from the email' })
  otp: string;

  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password: string;
}
