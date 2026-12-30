"use client";
import { useCallback, useEffect, useState } from "react";
import { Ban, Trash2, UserCheck } from "lucide-react";
import { errorText, plural } from "@/lib/admin";
import { supabase } from "@/lib/supabase";
import { useCatalog } from "@/components/catalog-provider";
import { Dropdown } from "@/components/dropdown";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { Button } from "@/components/ui/button";
import { ConfirmButton, SearchBox, Status, useAction } from "./parts";

type Member = {
  id: string;
  email: string | null;
  joined_at: string;
  last_seen_at: string | null;
  suspended: boolean;
  protected: boolean;
  review_count: number;
  total: number;
};
const pageSize = 25;
const date = (value: string) => new Date(value).toLocaleDateString("en-GB");

export function Users() {
  const { reload } = useCatalog();
  const act = useAction();
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState({ search: "", state: "all", page: 0 });
  const [rows, setRows] = useState<Member[] | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const { data, error } = await supabase!.rpc("admin_members", {
        search: query.search,
        state: query.state,
        page_index: query.page,
      });
      return error ? errorText(error) : (data as Member[]);
    } catch {
      return "Couldn’t reach the member list. Try again.";
    }
  }, [query]);
  const show = useCallback((result: string | Member[]) => {
    setError(typeof result === "string" ? result : "");
    setRows(typeof result === "string" ? null : result);
  }, []);
  useEffect(() => {
    let active = true;
    void load().then((result) => {
      if (active) show(result);
    });
    return () => {
      active = false;
    };
  }, [load, show]);
  // Wait for a pause in typing before asking the database.
  useEffect(() => {
    const timer = setTimeout(
      () =>
        setQuery((q) =>
          q.search === search.trim()
            ? q
            : { ...q, search: search.trim(), page: 0 },
        ),
      300,
    );
    return () => clearTimeout(timer);
  }, [search]);
  async function change(request: Parameters<typeof act>[0], success: string) {
    if (!(await act(request, success))) return;
    const result = await load();
    // Deleting the last person on a page leaves it empty; step back.
    if (Array.isArray(result) && !result.length && query.page > 0)
      setQuery((q) => ({ ...q, page: q.page - 1 }));
    else show(result);
  }
  const total = Number(rows?.[0]?.total ?? 0);
  return (
    <section className="desk-panel">
      <div className="desk-tools">
        <SearchBox
          label="Search by email"
          value={search}
          onChange={setSearch}
        />
        <Dropdown
          aria-label="Status"
          value={query.state}
          onChange={(e) =>
            setQuery((q) => ({ ...q, state: e.target.value, page: 0 }))
          }
        >
          <option value="all">Everyone</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
        </Dropdown>
      </div>
      {error && (
        <p role="alert" className="desk-alert">
          {error}
        </p>
      )}
      {!error && !rows && <LoadingSkeleton label="Loading users" />}
      {rows && (
        <p className="desk-count" role="status">
          {plural(total, "user")}
        </p>
      )}
      <div className="desk-rows">
        {rows?.map((member) => {
          const name = member.email || "this account";
          const reviews = plural(Number(member.review_count), "review");
          return (
            <article className="desk-row" key={member.id}>
              <div className="desk-row-main">
                <h3>
                  {member.email || member.id}{" "}
                  {member.protected ? (
                    <Status tone="on">Administrator</Status>
                  ) : (
                    <Status tone={member.suspended ? "off" : "on"}>
                      {member.suspended ? "Suspended" : "Active"}
                    </Status>
                  )}
                </h3>
                <p>
                  Joined {date(member.joined_at)} ·{" "}
                  {member.last_seen_at
                    ? `Last sign-in ${date(member.last_seen_at)}`
                    : "Never signed in"}{" "}
                  · {reviews}
                </p>
              </div>
              {!member.protected && (
                <div className="desk-row-actions">
                  <ConfirmButton
                    icon={
                      member.suspended ? (
                        <UserCheck size={16} />
                      ) : (
                        <Ban size={16} />
                      )
                    }
                    label={member.suspended ? "Reactivate" : "Suspend"}
                    name={name}
                    question={
                      member.suspended
                        ? `Reactivate ${name}?`
                        : `Suspend ${name}?`
                    }
                    detail={
                      member.suspended
                        ? "They can sign in again."
                        : "They are signed out and can’t save or review."
                    }
                    confirm={member.suspended ? "Reactivate" : "Suspend"}
                    onConfirm={() =>
                      change(
                        supabase!.rpc("admin_set_suspension", {
                          account_id: member.id,
                          suspend: !member.suspended,
                        }),
                        member.suspended
                          ? `${name} is active again.`
                          : `${name} is suspended.`,
                      )
                    }
                  />
                  <ConfirmButton
                    icon={<Trash2 size={16} />}
                    label="Delete"
                    name={name}
                    question={`Delete ${name}?`}
                    detail={`This also deletes their ${reviews} and saved places. It can’t be undone.`}
                    confirm="Delete user"
                    danger
                    onConfirm={async () => {
                      await change(
                        supabase!.rpc("admin_delete_account", {
                          account_id: member.id,
                        }),
                        `${name} deleted.`,
                      );
                      await reload();
                    }}
                  />
                </div>
              )}
            </article>
          );
        })}
      </div>
      {rows?.length === 0 && <p className="desk-empty">No users match.</p>}
      {total > pageSize && (
        <div className="desk-pages">
          <Button
            variant="outline"
            disabled={query.page === 0}
            onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}
          >
            Previous
          </Button>
          <span>
            Page {query.page + 1} of {Math.ceil(total / pageSize)}
          </span>
          <Button
            variant="outline"
            disabled={(query.page + 1) * pageSize >= total}
            onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  );
}
