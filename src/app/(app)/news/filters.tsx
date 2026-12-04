import Form from "next/form";
import Link from "next/link";
import { Search } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { InterfaceLanguage } from "@/lib/auth/preferences";
import type { NewsTag } from "@/lib/news";
import type { NewsSearch } from "@/components/news/news-urls";
import styles from "@/components/news/news.module.css";

export function NewsFilters({
  language,
  search,
  tags,
}: {
  language: InterfaceLanguage;
  search: NewsSearch;
  tags: NewsTag[];
}) {
  const th = language === "th";
  const options = [
    { value: "", label: th ? "ทุกทีม" : "All teams" },
    ...tags.map(({ key, nameTh, nameEn }) => ({
      value: key,
      label: th ? nameTh : nameEn,
    })),
  ];

  return (
    <Form action="/news" className={`product-card ${styles.filter}`}>
      <div className={styles.filterField}>
        <label htmlFor="news-query">{th ? "ค้นหาข่าว" : "Search news"}</label>
        <Input
          id="news-query"
          name="q"
          type="search"
          defaultValue={search.query}
          maxLength={120}
          className="h-10"
        />
      </div>
      <div className={styles.filterField}>
        <label id="news-team-label" htmlFor="news-team">
          {th ? "ทีมที่เกี่ยวข้อง" : "Related team"}
        </label>
        <Select name="tag" items={options} defaultValue={search.tag}>
          <SelectTrigger
            id="news-team"
            aria-labelledby="news-team-label"
            className="w-full min-w-0 data-[size=default]:h-10"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent alignItemWithTrigger={false}>
            {options.map(({ value, label }) => (
              <SelectItem key={value} value={value}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className={styles.filterActions}>
        <Button type="submit" className="h-10">
          <Search size={16} aria-hidden="true" />
          {th ? "ค้นหา" : "Search"}
        </Button>
        {(search.query || search.tag) && (
          <Link
            href="/news"
            className={buttonVariants({ variant: "ghost", className: "h-10" })}
          >
            {th ? "ล้างตัวกรอง" : "Clear filters"}
          </Link>
        )}
      </div>
    </Form>
  );
}
