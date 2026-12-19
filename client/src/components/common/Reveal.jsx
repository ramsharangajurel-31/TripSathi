import { motion, useReducedMotion } from "framer-motion";

/**
 * Fades its content in and lifts it a little the first time it scrolls into
 * view (Framer Motion). People who prefer reduced motion get the content
 * straight away, and printing always shows everything (see polish.css).
 *
 * Props
 *  as         wrapper tag (default "div")
 *  className  extra class
 */
export default function Reveal({ as = "div", className, children }) {
  const reduceMotion = useReducedMotion();
  const Tag = motion[as] ?? motion.div;

  if (reduceMotion) {
    const Plain = as;
    return <Plain className={className}>{children}</Plain>;
  }

  return (
    <Tag
      className={`reveal-motion${className ? ` ${className}` : ""}`}
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.08, margin: "0px 0px -40px 0px" }}
      transition={{ duration: 0.45, ease: "easeOut" }}
    >
      {children}
    </Tag>
  );
}
