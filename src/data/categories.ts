import type { Category } from '../types/tool';

// All 12 AI categories in English
export const CATEGORIES: Category[] = [
  {
    id: 'cat-1',
    slug: 'ai-chatbots',
    name: 'AI Chatbots',
    description: 'Conversational assistants for Q&A, brainstorming, analysis, and daily reasoning.',
    iconName: 'MessageSquare',
  },
  {
    id: 'cat-2',
    slug: 'ai-image-generation',
    name: 'AI Image Generation',
    description: 'Text-to-image generators, illustration studios, and visual design engines.',
    iconName: 'Image',
  },
  {
    id: 'cat-3',
    slug: 'ai-video-generation',
    name: 'AI Video Generation',
    description: 'Generate, edit, and animate realistic or stylized videos from prompts and clips.',
    iconName: 'Video',
  },
  {
    id: 'cat-4',
    slug: 'ai-voice-generation',
    name: 'AI Voice Generation',
    description: 'Lifelike text-to-speech, voice cloning, dubbing, and AI music creation.',
    iconName: 'Mic',
  },
  {
    id: 'cat-5',
    slug: 'ai-coding',
    name: 'AI Coding',
    description: 'Code editors, autocomplete copilots, debugging helpers, and full-stack builders.',
    iconName: 'Code2',
  },
  {
    id: 'cat-6',
    slug: 'ai-writing',
    name: 'AI Writing',
    description: 'Draft articles, refine grammar, paraphrase, and edit long-form documents.',
    iconName: 'PenTool',
  },
  {
    id: 'cat-7',
    slug: 'ai-marketing',
    name: 'AI Marketing',
    description: 'Create campaigns, ad creatives, social visuals, and customer outreach copy.',
    iconName: 'Megaphone',
  },
  {
    id: 'cat-8',
    slug: 'ai-education',
    name: 'AI Education',
    description: 'Personalized tutoring, language practice, flashcards, and guided study tools.',
    iconName: 'GraduationCap',
  },
  {
    id: 'cat-9',
    slug: 'ai-productivity',
    name: 'AI Productivity',
    description: 'Meeting transcription, note organization, slide decks, and workspace assistants.',
    iconName: 'Zap',
  },
  {
    id: 'cat-10',
    slug: 'ai-automation',
    name: 'AI Automation',
    description: 'Connect apps, schedule workflows, and automate repetitive tasks across APIs.',
    iconName: 'Workflow',
  },
  {
    id: 'cat-11',
    slug: 'ai-business',
    name: 'AI Business',
    description: 'Customer support agents, CRM intelligence, and enterprise operations.',
    iconName: 'Briefcase',
  },
  {
    id: 'cat-12',
    slug: 'ai-research',
    name: 'AI Research',
    description: 'Search peer-reviewed papers, synthesize documents, and verify citations.',
    iconName: 'FlaskConical',
  },
];
