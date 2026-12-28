import { Module } from '@nestjs/common';
import { EmailService } from './email.service';
import { RemindersService } from './reminders.service';

@Module({ providers: [EmailService, RemindersService] })
export class RemindersModule {}
