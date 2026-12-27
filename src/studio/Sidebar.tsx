import {
  BookOpen,
  House,
  Table2,
  SquareTerminal,
  Network,
  Users,
  ShieldCheck,
  Zap,
  HardDrive,
  Radio,
} from 'lucide-react';

import { followInside } from '../routing/followInside';
import type { StudioLocation } from '../routing/location';
import type { Route } from '../routing/routes';

/** A link the host adds to the sidebar, such as Usage in the cloud console. */
export interface HostLink {
  readonly label: string;
  readonly href: string;
  /** Marks the link as the page shown. */
  readonly current?: boolean;
}

/** The screens Studio owns, grouped by domain. */
const symbols = {
  home: House,
  'api-docs': BookOpen,
  tables: Table2,
  sql: SquareTerminal,
  schema: Network,
  users: Users,
  policies: ShieldCheck,
  functions: Zap,
  files: HardDrive,
  realtime: Radio,
};
const sections = [
  {
    label: 'Overview',
    entries: [
      { screen: 'home', label: 'Home', path: '/' },
      { screen: 'api-docs', label: 'API docs', path: '/api-docs' },
    ],
  },
  {
    label: 'Database',
    entries: [
      { screen: 'tables', label: 'Table editor', path: '/tables' },
      { screen: 'sql', label: 'SQL editor', path: '/sql' },
      { screen: 'schema', label: 'Schema', path: '/schema' },
    ],
  },
  {
    label: 'Auth',
    entries: [
      { screen: 'users', label: 'Users', path: '/users' },
      { screen: 'policies', label: 'Policies', path: '/policies' },
    ],
  },
  {
    label: 'Edge functions',
    entries: [{ screen: 'functions', label: 'Functions', path: '/functions' }],
  },
  { label: 'Storage', entries: [{ screen: 'files', label: 'Buckets', path: '/files' }] },
  {
    label: 'Realtime',
    entries: [{ screen: 'realtime', label: 'Private channels', path: '/realtime' }],
  },
] as const satisfies readonly {
  label: string;
  entries: readonly { screen: Route['screen']; label: string; path: string }[];
}[];

interface SidebarProps {
  readonly route: Route;
  readonly location: StudioLocation;
  /** The host's links, shown last under "Project". */
  readonly hostLinks: readonly HostLink[];
}

/** The project's sidebar: Studio's screens, then the host's links. */
export function Sidebar({ route, location, hostLinks }: SidebarProps) {
  return (
    <nav className="studio-sidebar" aria-label="Project">
      {sections.map((section) => (
        <div key={section.label} className="studio-sidebar-section">
          <span className="studio-sidebar-label">{section.label}</span>
          {section.entries.map((entry) => {
            const Icon = symbols[entry.screen];
            return (
              <a
                title={entry.label}
                key={entry.screen}
                href={location.href(entry.path)}
                aria-current={route.screen === entry.screen ? 'page' : undefined}
                onClick={(event) => {
                  followInside(event, location, entry.path);
                }}
              >
                <Icon size={19} aria-hidden="true" />
                <span>{entry.label}</span>
              </a>
            );
          })}
        </div>
      ))}
      {hostLinks.length > 0 && (
        <div className="studio-sidebar-section">
          <span className="studio-sidebar-label">Project</span>
          {hostLinks.map((link) => (
            <a key={link.href} href={link.href} aria-current={link.current ? 'page' : undefined}>
              {link.label}
            </a>
          ))}
        </div>
      )}
    </nav>
  );
}
