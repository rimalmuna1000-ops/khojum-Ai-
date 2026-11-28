import {
  Briefcase,
  Code2,
  FlaskConical,
  GraduationCap,
  Image,
  Megaphone,
  MessageSquare,
  Mic,
  PenTool,
  Video,
  Workflow,
  Zap,
} from 'lucide-react';
import type { Category } from '../types/tool';

interface CategoryIconProps {
  name: Category['iconName'];
  className?: string;
}

export function CategoryIcon({ name, className = 'h-5 w-5' }: CategoryIconProps) {
  switch (name) {
    case 'MessageSquare':
      return <MessageSquare className={className} />;
    case 'Image':
      return <Image className={className} />;
    case 'Video':
      return <Video className={className} />;
    case 'Mic':
      return <Mic className={className} />;
    case 'Code2':
      return <Code2 className={className} />;
    case 'PenTool':
      return <PenTool className={className} />;
    case 'Megaphone':
      return <Megaphone className={className} />;
    case 'GraduationCap':
      return <GraduationCap className={className} />;
    case 'Zap':
      return <Zap className={className} />;
    case 'Workflow':
      return <Workflow className={className} />;
    case 'Briefcase':
      return <Briefcase className={className} />;
    case 'FlaskConical':
      return <FlaskConical className={className} />;
  }
}
