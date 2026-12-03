import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ServeStaticModule } from '@nestjs/serve-static';
import { ThrottlerModule } from '@nestjs/throttler';
import { join } from 'path';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AdminModule } from './admin/admin.module';
import { ProductsModule } from './products/products.module';
import { UserAuthModule } from './user-auth/user-auth.module';
import { OrdersModule } from './orders/orders.module';
import { SettingsModule } from './settings/settings.module';
import { MailModule } from './mail/mail.module';
import { CategoriesModule } from './categories/categories.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const url = config.get<string>('DATABASE_URL');
        const host = config.get<string>('DB_HOST', 'localhost');
        const isSocket = !url && host.startsWith('/');
        const isLocal =
          !url && (host === 'localhost' || host === '127.0.0.1');
        // Variabilele de mediu sunt string-uri: 'false' ar fi truthy fără parsare explicită.
        const syncRaw = config.get<string>('DB_SYNC');
        const synchronize =
          syncRaw === undefined ? isLocal || isSocket : String(syncRaw) === 'true';
        // DB_SSL=true/false forțează; implicit TLS doar pentru baze remote (ex. Neon).
        const sslRaw = config.get<string>('DB_SSL');
        const useSsl =
          sslRaw === undefined ? !(isLocal || isSocket) : String(sslRaw) === 'true';
        const ssl = useSsl ? { rejectUnauthorized: false } : false;
        const base = { type: 'postgres' as const, autoLoadEntities: true, synchronize, ssl };
        if (url) return { ...base, url };
        return {
          ...base,
          host,
          port: Number(config.get<string>('DB_PORT', '5432')),
          username: config.get<string>('DB_USER', 'postgres'),
          password: config.get<string>('DB_PASS', 'postgres'),
          database: config.get<string>('DB_NAME', 'distrident_db'),
        };
      },
    }),
    ServeStaticModule.forRoot({
      rootPath: join(__dirname, '..', 'public'),
      serveRoot: '/public',
    }),
    ThrottlerModule.forRoot([{
      ttl: 60000,
      limit: 10,
    }]),
    MailModule,
    AdminModule,
    ProductsModule,
    UserAuthModule,
    OrdersModule,
    SettingsModule,
    CategoriesModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
