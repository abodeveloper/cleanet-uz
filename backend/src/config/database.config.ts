import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';

export default registerAs('database', (): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: parseInt(process.env.DB_PORT ?? '5432', 10),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: process.env.DB_NAME ?? 'cleanet_erp',
  autoLoadEntities: true,
  synchronize: process.env.DB_SYNCHRONIZE === 'true',
  logging: process.env.DB_LOGGING === 'true',
  // JIT o'chiq: planner katta deb baholagan so'rovni Postgres avval kompilyatsiya
  // qiladi. «Murojaatlar» so'rovlarida ichki so'rov ko'p, kompilyatsiyaning o'zi
  // 20 soniyagacha cho'zilardi (3 000 ochiq murojaatda, JIT'siz 0,2 s; 2026-12-27).
  // Bu yerda, server sozlamasida emas: har muhitda bir xil bo'lsin.
  extra: { options: '-c jit=off' },
}));
