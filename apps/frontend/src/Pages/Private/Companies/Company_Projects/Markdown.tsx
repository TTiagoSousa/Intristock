import { Fragment } from 'react';
import { parseMarkdown, type Md_Inline } from './parseMarkdown';

const Inline = ({ items }: { items: Md_Inline[] }) => (
  <>
    {items.map((item, index) => {
      switch (item.type) {
        case 'bold':
          return <strong key={index}>{item.text}</strong>;
        case 'italic':
          return <em key={index}>{item.text}</em>;
        case 'code':
          return <code key={index}>{item.text}</code>;
        case 'link':
          return (
            <a key={index} href={item.href} target="_blank" rel="noopener noreferrer">
              {item.text}
            </a>
          );
        default:
          return <Fragment key={index}>{item.text}</Fragment>;
      }
    })}
  </>
);

/** As descrições e os comentários em Markdown (o pequeno do `markdown.ts`, sem HTML cru). */
const Markdown = ({ text }: { text: string }) => (
  <div className="Project_Markdown">
    {parseMarkdown(text).map((block, index) => {
      switch (block.type) {
        case 'heading': {
          const Tag = (['h3', 'h4', 'h5'] as const)[block.level - 1];
          return (
            <Tag key={index}>
              <Inline items={block.content} />
            </Tag>
          );
        }
        case 'list': {
          const Tag = block.ordered ? 'ol' : 'ul';
          return (
            <Tag key={index}>
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>
                  <Inline items={item} />
                </li>
              ))}
            </Tag>
          );
        }
        case 'quote':
          return (
            <blockquote key={index}>
              <Inline items={block.content} />
            </blockquote>
          );
        case 'code':
          return <pre key={index}>{block.text}</pre>;
        case 'rule':
          return <hr key={index} />;
        default:
          return (
            <p key={index}>
              <Inline items={block.content} />
            </p>
          );
      }
    })}
  </div>
);

export default Markdown;
