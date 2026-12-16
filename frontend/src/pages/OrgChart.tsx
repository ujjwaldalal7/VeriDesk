import { ChevronDown, ChevronRight, Network, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import Avatar from "../components/ui/Avatar";
import Card from "../components/ui/Card";
import EmptyState from "../components/ui/EmptyState";
import Input from "../components/ui/Input";
import PageHeader from "../components/ui/PageHeader";
import Skeleton from "../components/ui/Skeleton";
import { useToast } from "../components/ui/Toast";
import { useAppSelector } from "../hooks/redux";
import { getOrgChart, type OrgNode } from "../services/analyticsApi";
import { getApiErrorMessage } from "../utils/apiError";

interface TreeNode extends OrgNode {
  children: TreeNode[];
}

const buildTree = (nodes: OrgNode[]) => {
  const byId = new Map<string, TreeNode>(nodes.map((n) => [n.id, { ...n, children: [] }]));
  const roots: TreeNode[] = [];

  for (const node of byId.values()) {
    const parent = node.managerId ? byId.get(node.managerId) : undefined;
    // guard against accidental cycles (A manages B manages A)
    let cyclic = false;
    for (let p = parent, hops = 0; p && hops < 50; p = p.managerId ? byId.get(p.managerId) : undefined, hops += 1) {
      if (p.id === node.id) cyclic = true;
    }
    if (parent && !cyclic) parent.children.push(node);
    else roots.push(node);
  }

  return roots;
};

const countAll = (node: TreeNode): number =>
  node.children.reduce((sum, c) => sum + 1 + countAll(c), 0);

const matches = (node: TreeNode, q: string): boolean =>
  `${node.name} ${node.designation} ${node.department}`.toLowerCase().includes(q) ||
  node.children.some((c) => matches(c, q));

function NodeCard({
  node,
  collapsed,
  onToggle,
  highlighted
}: {
  node: TreeNode;
  collapsed: boolean;
  onToggle: () => void;
  highlighted: boolean;
}) {
  const role = useAppSelector((s) => s.auth.user?.role);
  const canOpen = role !== "EMPLOYEE";

  const body = (
    <div className="flex items-center gap-3">
      <Avatar name={node.name} size="lg" />
      <div className="min-w-0 text-left">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">
          {node.name}
          {node.isMe && <span className="ml-1.5 rounded bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">YOU</span>}
        </p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{node.designation}</p>
        <p className="mt-0.5 truncate text-[11px] font-medium text-blue-600 dark:text-blue-300">{node.department}</p>
      </div>
    </div>
  );

  return (
    <div className="inline-block">
      <div
        className={[
          "relative w-60 rounded-xl border bg-white p-3 shadow-soft transition hover:shadow-lift dark:bg-slate-900",
          highlighted ? "border-blue-500 ring-4 ring-blue-500/15" : "border-slate-200 dark:border-slate-700"
        ].join(" ")}
      >
        {canOpen ? <Link to={`/employees/${node.id}`} className="block">{body}</Link> : body}
        {node.children.length > 0 && (
          <button
            type="button"
            onClick={onToggle}
            aria-label={collapsed ? "Expand team" : "Collapse team"}
            className="absolute -bottom-3 left-1/2 z-10 flex h-6 -translate-x-1/2 items-center gap-0.5 rounded-full border border-slate-200 bg-white px-1.5 text-[11px] font-semibold text-slate-600 shadow-soft hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
          >
            {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
            {countAll(node)}
          </button>
        )}
      </div>
    </div>
  );
}

function Branch({ node, query, collapsedIds, toggle }: { node: TreeNode; query: string; collapsedIds: Set<string>; toggle: (id: string) => void }) {
  const visibleChildren = query ? node.children.filter((c) => matches(c, query)) : node.children;
  const collapsed = collapsedIds.has(node.id) && !query;
  const self = query ? `${node.name} ${node.designation} ${node.department}`.toLowerCase().includes(query) : false;

  return (
    <li>
      <NodeCard node={node} collapsed={collapsed} onToggle={() => toggle(node.id)} highlighted={self} />
      {!collapsed && visibleChildren.length > 0 && (
        <ul>
          {visibleChildren.map((child) => (
            <Branch key={child.id} node={child} query={query} collapsedIds={collapsedIds} toggle={toggle} />
          ))}
        </ul>
      )}
    </li>
  );
}

export default function OrgChart() {
  const toast = useToast();
  const tenant = useAppSelector((s) => s.tenant.current);
  const role = useAppSelector((s) => s.auth.user?.role);

  const [nodes, setNodes] = useState<OrgNode[] | null>(null);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());

  useEffect(() => {
    getOrgChart()
      .then(setNodes)
      .catch((e) => toast.error(getApiErrorMessage(e, "Unable to load the org chart.")));
  }, [toast]);

  const roots = useMemo(() => (nodes ? buildTree(nodes) : []), [nodes]);
  const q = query.trim().toLowerCase();
  const visibleRoots = q ? roots.filter((r) => matches(r, q)) : roots;

  const toggle = (id: string) =>
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  return (
    <div className="px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1600px]">
        <PageHeader
          eyebrow="People"
          title="Org chart"
          description="Who reports to whom. Lines follow the manager assignments set in Users & Access."
          actions={
            <div className="relative w-64">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a person or team" className="pl-10" />
            </div>
          }
        />

        {!nodes ? (
          <Skeleton className="h-80" />
        ) : nodes.length === 0 ? (
          <Card><EmptyState icon={Network} title="No people to show yet" description="Employees appear here once they are onboarding or active." /></Card>
        ) : (
          <Card className="overflow-x-auto p-8">
            <div className="mx-auto w-max min-w-full">
              <ul className="org-tree">
                <li>
                  <div className="inline-block rounded-xl bg-slate-900 px-5 py-3 text-sm font-semibold text-white shadow-soft dark:bg-slate-100 dark:text-slate-900">
                    {tenant?.name ?? "Organisation"}
                  </div>
                  {visibleRoots.length > 0 && (
                    <ul>
                      {visibleRoots.map((root) => (
                        <Branch key={root.id} node={root} query={q} collapsedIds={collapsed} toggle={toggle} />
                      ))}
                    </ul>
                  )}
                </li>
              </ul>
            </div>
            {q && visibleRoots.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Nobody matches “{query}”.</p>}
            {(role === "SUPER_ADMIN") && roots.length > 6 && (
              <p className="mt-6 text-center text-xs text-slate-500">
                Many people have no manager yet. <Link to="/users" className="font-medium text-blue-600 hover:underline">Assign managers</Link> to build reporting lines.
              </p>
            )}
          </Card>
        )}
      </div>
    </div>
  );
}
