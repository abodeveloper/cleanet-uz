import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ArticleView } from '../../entities/article-view.entity';
import { Article } from '../../entities/article.entity';
import { AiAssistantModule } from '../ai-assistant/ai-assistant.module';
import { ArticlesController } from './articles.controller';
import { ArticlesService } from './articles.service';

@Module({
  imports: [
    // «AI yozib bersin» — bir xil provayder, oylik hisob va sarf jurnali.
    AiAssistantModule,
    TypeOrmModule.forFeature([Article, ArticleView]),
  ],
  controllers: [ArticlesController],
  providers: [ArticlesService],
})
export class ArticlesModule {}
