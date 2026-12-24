import { capPageLifetime } from "./page-lifetime";
import { unstable_cache } from "next/cache";
import { getStoreData, type StoreSource } from "./store-data";
import type { Category, Exam } from "./store-types";

type CategoryTree = Category & {
  boards?: {
    is_active: boolean;
    name: string;
    short_name?: string;
    board_id?: string;
    exams?: Exam[];
  }[];
  viral_names?: string[];
  sub_preview?: string;
  description?: string;
};

const readDirectory = unstable_cache(
  async () => {
    const read = { source: "unavailable" as StoreSource };
    const tree = await getStoreData<CategoryTree[]>("categories", "data/categories.json", [], {
      publicGroups: true,
      onRead: ({ source }) => {
        read.source = source;
      },
    });
    const exams: Exam[] = [];
    const categories = tree
      .filter((category) => category.is_active)
      .map((category) => {
        const categoryExams = (category.boards ?? [])
          .filter((board) => board.is_active)
          .flatMap((board) =>
            (board.exams ?? [])
              .filter((exam) => exam.is_active)
              .map((exam) => ({
                ...exam,
                id: String(exam.id),
                category_id: category.id,
                category_name: category.name,
                board: board.short_name || board.name,
                board_id: board.board_id,
              }))
          );
        exams.push(...categoryExams);
        const examIds = category.boards?.length
          ? categoryExams.map((exam) => exam.id)
          : (category.exam_ids ?? []);
        return {
          id: category.id,
          name: category.name,
          name_hi: category.name_hi || category.name,
          icon: category.icon || "📁",
          logo_url: category.logo_url || "",
          color: category.color || "bg-amber-600",
          priority: category.priority,
          is_active: true,
          state_or_group: category.state_or_group,
          exam_ids: examIds,
          exam_count: examIds.length,
          viral_names: category.viral_names ?? [],
          sub_preview: category.sub_preview ?? "",
          description: category.description ?? "",
          created_at: category.created_at,
          updated_at: category.updated_at,
          boards: [],
        };
      })
      .sort((a, b) => (a.priority || 0) - (b.priority || 0));
    const directory = { categories, exams, source: read.source };
    // Do not persist a temporary local fallback in the weekly directory cache.
    if (read.source !== "primary") throw new DirectoryFallback(directory);
    return directory;
  },
  ["arkado-public-exam-directory-v1"],
  { revalidate: 604800, tags: ["arkado-search-tree"] }
);

class DirectoryFallback extends Error {
  constructor(readonly directory: Awaited<ReturnType<typeof readDirectory>>) {
    super("Directory fallback");
  }
}

export async function getPublicExamDirectory() {
  try {
    return await readDirectory();
  } catch (error) {
    if (error instanceof DirectoryFallback) {
      await capPageLifetime(300);
      return error.directory;
    }
    throw error;
  }
}
