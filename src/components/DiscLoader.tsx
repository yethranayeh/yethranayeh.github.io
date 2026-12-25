import styles from "./DiscLoader.module.scss";

const sizeClasses = {
  16: styles.size16,
  32: styles.size32,
  48: styles.size48,
};

export function DiscLoader({ size = 16 }: { size?: 16 | 32 | 48 }) {
  return <span aria-hidden="true" className={`${styles.disc} ${sizeClasses[size]}`} />;
}
