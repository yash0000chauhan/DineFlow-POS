"use client";

import { FolderOpen, FolderPlus, Plus, SearchX, Tags, UtensilsCrossed } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";

import { setCategoryArchived, setMenuItemArchived } from "../actions";
import { menuHref } from "../menu-url";
import type { MenuCategory, MenuItem } from "../queries";
import type { MenuFilters } from "../schemas";
import { CategoriesSheet } from "./categories-sheet";
import { CategoryFormDialog } from "./category-form-dialog";
import { ItemFormDialog } from "./item-form-dialog";
import { MenuItemCard } from "./menu-item-card";
import { MenuItemTable } from "./menu-item-table";
import { MenuToolbar } from "./menu-toolbar";

type Confirm =
  | { kind: "item"; item: MenuItem; archive: boolean }
  | { kind: "category"; category: MenuCategory; archive: boolean }
  | null;

export function MenuManager({
  categories,
  items,
  totalActiveItems,
  filters,
  currency,
  canManage,
  initialAction,
}: {
  categories: MenuCategory[];
  items: MenuItem[];
  totalActiveItems: number;
  filters: MenuFilters;
  currency: string;
  canManage: boolean;
  initialAction: "new-item" | "new-category" | null;
}) {
  const router = useRouter();
  const [itemDialog, setItemDialog] = useState<{ open: boolean; item: MenuItem | null }>(() => ({
    open: canManage && initialAction === "new-item",
    item: null,
  }));
  const [categoryDialog, setCategoryDialog] = useState<{
    open: boolean;
    category: MenuCategory | null;
  }>(() => ({
    open: canManage && initialAction === "new-category",
    category: null,
  }));
  const [sheetOpen, setSheetOpen] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [confirming, startConfirm] = useTransition();

  useEffect(() => {
    if (initialAction) router.replace(menuHref(filters), { scroll: false });
  }, [initialAction, filters, router]);

  const categoryNames = new Map(categories.map((c) => [c.id, c.name]));
  const nextSortOrder = categories.reduce((max, c) => Math.max(max, c.sortOrder), 0) + 1;
  const hasFilters = Boolean(filters.q || filters.category || filters.status !== "active");
  const activeCategory = categories.find((c) => c.id === filters.category);

  function runConfirm() {
    if (!confirm) return;
    startConfirm(async () => {
      const result =
        confirm.kind === "item"
          ? await setMenuItemArchived({ id: confirm.item.id, archived: confirm.archive })
          : await setCategoryArchived({ id: confirm.category.id, archived: confirm.archive });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      const name = confirm.kind === "item" ? confirm.item.name : confirm.category.name;
      toast.success(`${name} ${confirm.archive ? "archived" : "restored"}`);
      setConfirm(null);
    });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Menu"
        description={
          canManage
            ? "Manage dishes, prices, photos and availability."
            : "Browse dishes, prices and availability."
        }
        actions={
          canManage ? (
            <>
              <Button variant="outline" className="h-10" onClick={() => setSheetOpen(true)}>
                <Tags className="size-4" aria-hidden />
                Categories
              </Button>
              <Button
                className="h-10"
                onClick={() => setItemDialog({ open: true, item: null })}
                disabled={!categories.some((c) => c.isActive)}
              >
                <Plus className="size-4" aria-hidden />
                New item
              </Button>
            </>
          ) : null
        }
      />

      {categories.length === 0 ? (
        <EmptyState
          icon={FolderOpen}
          title="No categories yet"
          description={
            canManage
              ? "Create a category such as Starters or Beverages, then add dishes to it."
              : "An owner or manager has not set up the menu yet."
          }
          action={
            canManage ? (
              <Button onClick={() => setCategoryDialog({ open: true, category: null })}>
                <FolderPlus className="size-4" aria-hidden />
                Create first category
              </Button>
            ) : null
          }
        />
      ) : (
        <>
          <MenuToolbar
            filters={filters}
            categories={categories}
            totalActiveItems={totalActiveItems}
          />

          {activeCategory && !activeCategory.isActive ? (
            <p className="bg-muted/50 text-muted-foreground rounded-lg border border-dashed px-4 py-3 text-sm">
              This category is archived, so its items are hidden from ordering.
              {canManage ? " Restore it from Categories to sell them again." : null}
            </p>
          ) : null}

          <p
            className="text-muted-foreground text-sm"
            aria-live="polite"
            data-testid="menu-result-count"
          >
            {items.length} {items.length === 1 ? "item" : "items"}
          </p>

          {items.length === 0 ? (
            hasFilters ? (
              <EmptyState
                icon={SearchX}
                title="No items match these filters"
                description="Try a different search or category."
                action={
                  <Button asChild variant="outline">
                    <Link
                      href={menuHref(filters, { q: "", category: undefined, status: "active" })}
                    >
                      Clear filters
                    </Link>
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={UtensilsCrossed}
                title="No menu items yet"
                description={
                  canManage
                    ? "Add your first dish to start taking orders."
                    : "Nothing on the menu yet."
                }
                action={
                  canManage ? (
                    <Button onClick={() => setItemDialog({ open: true, item: null })}>
                      <Plus className="size-4" aria-hidden />
                      Add first item
                    </Button>
                  ) : null
                }
              />
            )
          ) : filters.view === "list" ? (
            <MenuItemTable
              items={items}
              categoryNames={categoryNames}
              currency={currency}
              canManage={canManage}
              onEdit={(item) => setItemDialog({ open: true, item })}
              onArchive={(item) =>
                setConfirm({ kind: "item", item, archive: item.archivedAt === null })
              }
            />
          ) : (
            <div
              className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
              data-testid="menu-grid"
            >
              {items.map((item, index) => (
                <MenuItemCard
                  key={item.id}
                  item={item}
                  categoryName={categoryNames.get(item.categoryId) ?? ""}
                  currency={currency}
                  canManage={canManage}
                  priority={index < 4}
                  onEdit={() => setItemDialog({ open: true, item })}
                  onArchive={() =>
                    setConfirm({ kind: "item", item, archive: item.archivedAt === null })
                  }
                />
              ))}
            </div>
          )}
        </>
      )}

      {canManage ? (
        <>
          <ItemFormDialog
            open={itemDialog.open}
            onOpenChange={(open) => setItemDialog((s) => ({ ...s, open }))}
            item={itemDialog.item}
            categories={categories}
            defaultCategoryId={activeCategory?.isActive ? activeCategory.id : undefined}
          />
          <CategoryFormDialog
            open={categoryDialog.open}
            onOpenChange={(open) => setCategoryDialog((s) => ({ ...s, open }))}
            category={categoryDialog.category}
            nextSortOrder={nextSortOrder}
          />
          <CategoriesSheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            categories={categories}
            onCreate={() => setCategoryDialog({ open: true, category: null })}
            onEdit={(category) => setCategoryDialog({ open: true, category })}
            onToggleArchive={(category) =>
              setConfirm({ kind: "category", category, archive: category.isActive })
            }
          />
          <ConfirmDialog
            open={confirm !== null}
            onOpenChange={(open) => !open && setConfirm(null)}
            pending={confirming}
            destructive={confirm?.archive ?? false}
            title={
              confirm === null
                ? ""
                : confirm.kind === "item"
                  ? `${confirm.archive ? "Archive" : "Restore"} ${confirm.item.name}?`
                  : `${confirm.archive ? "Archive" : "Restore"} ${confirm.category.name}?`
            }
            description={
              confirm === null
                ? ""
                : confirm.kind === "item"
                  ? confirm.archive
                    ? "The item is removed from the menu and can no longer be ordered. Past orders and invoices are not affected. You can restore it later."
                    : "The item returns to the menu with its current price and availability."
                  : confirm.archive
                    ? `${confirm.category.itemCount} ${confirm.category.itemCount === 1 ? "item" : "items"} in this category will be hidden from ordering. Nothing is deleted and you can restore it later.`
                    : "The category and its items become available for ordering again."
            }
            confirmLabel={confirm?.archive ? "Archive" : "Restore"}
            onConfirm={runConfirm}
          />
        </>
      ) : null}
    </div>
  );
}
