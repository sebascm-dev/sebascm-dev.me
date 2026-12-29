import { pgTable, serial, text, varchar, integer, timestamp, boolean, date, index, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

// Perfil personal — un solo registro
export const profile = pgTable("profile", {
  id: serial("id").primaryKey(),
  // Datos personales
  firstName: varchar("first_name", { length: 100 }),
  lastName1: varchar("last_name_1", { length: 100 }),
  lastName2: varchar("last_name_2", { length: 100 }),
  birthDate: date("birth_date"),
  dni: varchar("dni", { length: 20 }),
  email: varchar("email", { length: 100 }),
  phone: varchar("phone", { length: 30 }),
  location: varchar("location", { length: 150 }),
  province: varchar("province", { length: 100 }),
  zip: varchar("zip", { length: 10 }),
  community: varchar("community", { length: 150 }),
  country: varchar("country", { length: 100 }),
  // Datos profesionales
  jobTitle: varchar("job_title", { length: 100 }),
  experience: integer("experience"),
  degree: varchar("degree", { length: 150 }),
  bio: text("bio"),
  available: boolean("available").default(false),
  // Redes sociales
  github: text("github"),
  linkedin: text("linkedin"),
  twitter: text("twitter"),
  instagram: text("instagram"),
  youtube: text("youtube"),
  website: text("website"),
  // Archivos en R2
  avatarUrl: text("avatar_url"),
  avatarKey: text("avatar_key"),
  cvUrl: text("cv_url"),
  cvKey: text("cv_key"),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Ajustes del sitio público — un solo registro, flags de features
export const settings = pgTable("settings", {
  id: serial("id").primaryKey(),
  activityTooltipEnabled: boolean("activity_tooltip_enabled").default(true),
  updatedAt: timestamp("updated_at").defaultNow(),
});

// Proyectos
export const projects = pgTable("projects", {
  id: serial("id").primaryKey(),
  slug: varchar("slug", { length: 100 }).notNull().unique(),
  title: varchar("title", { length: 150 }).notNull(),
  description: text("description"),
  content: text("content"), // contenido del blog en markdown
  coverUrl: text("cover_url"),
  coverKey: text("cover_key"),
  techStack: text("tech_stack").array(),
  highlights: text("highlights").array(),
  features: text("features").array(),
  status: varchar("status", { length: 30 }),
  // "AAAA-MM" en uso normal — length de sobra a propósito, es un margen de seguridad por si
  // la IA se desvía del formato alguna vez, para que eso no tire abajo el guardado entero.
  periodStart: varchar("period_start", { length: 20 }),
  periodEnd: varchar("period_end", { length: 20 }),
  liveUrl: text("live_url"),
  repoUrl: text("repo_url"),
  // ID de GitHub del repositorio: no cambia aunque se renombre. Vacío en las fichas creadas a mano.
  repoId: varchar("repo_id", { length: 64 }).unique(),
  published: boolean("published").default(false),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => [
  index("projects_published_created_at_idx").on(table.published, table.createdAt),
]);

// Imágenes de un proyecto además de la portada: mockups e imágenes referenciadas desde el markdown
export const projectImages = pgTable("project_images", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => projects.id, { onDelete: "cascade" }),
  url: text("url").notNull(),
  key: text("key").notNull(),
  kind: varchar("kind", { length: 20 }).notNull().default("mockup"), // 'mockup' | 'content' | 'video'
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow(),
}, (table) => [
  index("project_images_project_id_sort_order_idx").on(table.projectId, table.sortOrder),
]);

export const projectsRelations = relations(projects, ({ many }) => ({
  images: many(projectImages),
}));

export const projectImagesRelations = relations(projectImages, ({ one }) => ({
  project: one(projects, { fields: [projectImages.projectId], references: [projects.id] }),
}));

// Snapshots persistentes de actividad (12m, superconjunto de todos los rangos) y repos de GitHub.
// Evita paginar 30+ páginas GraphQL en cada entrada fría a /admin/github (~20 ms desde Postgres).
export const githubCache = pgTable("github_cache", {
  key: varchar("key", { length: 64 }).primaryKey(),
  payload: jsonb("payload").notNull(),
  fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});
