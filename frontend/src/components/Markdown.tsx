import ReactMarkdown, { type Components } from 'react-markdown'
import rehypeKatex from 'rehype-katex'
import remarkGfm from 'remark-gfm'
import remarkMath from 'remark-math'

const inlineComponents: Components = {
  p: ({ children }) => <span>{children}</span>,
}

/**
 * Markdown with tables (GFM) and LaTeX formulas ($...$ and $$...$$).
 * `inline` renders into a <span> without paragraphs, for use inside buttons and short texts.
 */
export function Markdown({ children, className, inline }: { children: string; className?: string; inline?: boolean }) {
  const Wrapper = inline ? 'span' : 'div'
  return (
    <Wrapper className={inline ? `block ${className ?? ''}` : className}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[rehypeKatex]}
        components={inline ? inlineComponents : undefined}
      >
        {children}
      </ReactMarkdown>
    </Wrapper>
  )
}
