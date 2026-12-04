import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import styles from "./Markdown.module.css";

// Raw HTML in the source is shown as text, never rendered, so anything a PM
// pastes is safe to display. Links to other sites open in a new tab.
const components = {
  a: ({ href, children, node: _node, ...rest }) => {
    const external = /^https?:\/\//i.test(href || "");
    return (
      <a href={href} {...rest} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {children}
      </a>
    );
  },
  // eslint-disable-next-line @next/next/no-img-element -- images can come from anywhere
  img: ({ src, alt, node: _node }) => <img src={src} alt={alt || ""} loading="lazy" />,
  table: ({ children, node: _node }) => <div className={styles.tableWrap}><table>{children}</table></div>,
};

/** Renders a walkthrough's Markdown (GitHub flavored: tables, task lists, code fences). */
export default function Markdown({ children }) {
  return (
    <div className={styles.markdown}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>{children || ""}</ReactMarkdown>
    </div>
  );
}
