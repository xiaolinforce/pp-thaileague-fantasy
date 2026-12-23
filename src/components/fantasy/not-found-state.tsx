import Link from "next/link";
import { FootballIcon } from "@/components/fantasy/football-icon";
import styles from "./not-found-state.module.css";

type NotFoundLink = { href: string; label: string };

/**
 * Shared card for a page, article, or league that cannot be shown. Pass copy
 * already written in the reader's language and one recovery link, plus an
 * optional second one.
 */
export function NotFoundState({
  title,
  description,
  action,
  secondaryAction,
}: {
  title: string;
  description: string;
  action: NotFoundLink;
  secondaryAction?: NotFoundLink;
}) {
  return (
    <section className={`product-card ${styles.card}`} data-localize="off">
      <div className={styles.pitch} aria-hidden="true">
        <span className={styles.digit}>4</span>
        <FootballIcon className={styles.ball} />
        <span className={styles.digit}>4</span>
      </div>
      <div className={styles.copy}>
        <h1>{title}</h1>
        <p>{description}</p>
        <div className={styles.actions}>
          <Link href={action.href} className="primary-button">
            {action.label}
          </Link>
          {secondaryAction ? (
            <Link href={secondaryAction.href} className="secondary-button">
              {secondaryAction.label}
            </Link>
          ) : null}
        </div>
      </div>
    </section>
  );
}
