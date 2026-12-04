import { motion as Motion, useReducedMotion } from 'framer-motion';

export function Reveal({ children, className }) {
  const reduced = useReducedMotion();
  return (
    <Motion.div
      className={className}
      initial={reduced ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2 }}
    >
      {children}
    </Motion.div>
  );
}
