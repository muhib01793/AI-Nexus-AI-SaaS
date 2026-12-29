import { IsEmail, IsString, Length } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
export class RegisterDto {
  @ApiProperty({ example: 'owner@company.com' })
  @IsEmail() email!: string;
  @ApiProperty({ minLength: 10, maxLength: 128, writeOnly: true })
  @IsString() @Length(10, 128) password!: string;
  @ApiProperty({ minLength: 2, maxLength: 120 })
  @IsString() @Length(2, 120) name!: string;
  @ApiProperty({ minLength: 2, maxLength: 80 })
  @IsString() @Length(2, 80) organizationName!: string;
}
export class LoginDto { @ApiProperty({ example: 'owner@company.com' }) @IsEmail() email!: string; @ApiProperty({ writeOnly: true, minLength: 10, maxLength: 128 }) @IsString() @Length(10, 128) password!: string; }
export class RefreshDto { @ApiProperty({ writeOnly: true, minLength: 32, maxLength: 256 }) @IsString() @Length(32, 256) refreshToken!: string; }
