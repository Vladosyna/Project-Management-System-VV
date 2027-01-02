// @ocs/ui — components on the Vionvision design tokens. The only package that may hold colours, fonts
// and styles (03-engineering-rules §4, §9). Importing it loads the token variables and component CSS.
import './styles/tokens.css';
import './styles/ui.css';
import './styles/work.css';

export {
  colors,
  brandColors,
  extensionColors,
  fontFamilies,
  typeStyles,
  space,
  radius,
  shadow,
  motif,
} from './tokens.ts';
export type { ColorToken, ThemedColor, TypeStyle } from './tokens.ts';
export { renderTokensCss } from './css.ts';
export { I18nProvider, useI18n } from './i18n-context.tsx';
export { ReportPage, ReportSection } from './components/report-page.tsx';
export { DataTable } from './components/data-table.tsx';
export type { Column } from './components/data-table.tsx';
export { FilterBar } from './components/filter-bar.tsx';
export { MenuButton } from './components/menu-button.tsx';
export { GateTrack } from './components/gate-track.tsx';
export type { GateMark, GateState } from './components/gate-track.tsx';
export { ShareBar } from './components/share-bar.tsx';
export type { Share } from './components/share-bar.tsx';
export { Icon } from './components/icon.tsx';
export type { IconName } from './components/icon.tsx';
export { AppShell } from './components/app-shell.tsx';
export type { LinkRenderer, NavItem, ShellUser } from './components/app-shell.tsx';
export { Button, Card, LoadFailed, PageHeader, usePageTitle, StatusChip } from './components/basics.tsx';
export type { StatusTone } from './components/basics.tsx';
export {
  AuthLayout,
  CheckboxGroup,
  Form,
  FormMessage,
  PublicPage,
  SelectField,
  TextArea,
  TextField,
} from './components/forms.tsx';
export { Counters, SourceTag, WorkList } from './components/work-list.tsx';
export { ValueConflict, type ValueChoice } from './components/value-conflict.tsx';
export type { SourceIcon, WorkRow } from './components/work-list.tsx';
export { SettingList, StepList, type Setting, type StepItem } from './components/step-list.tsx';
export { StoreHeader } from './components/store-header.tsx';
export { AudienceComposer, SidePanel, Thread } from './components/side-panel.tsx';
export type { Audience, ThreadMessage } from './components/side-panel.tsx';
export { boardLanes, WeekBoard } from './components/week-board.tsx';
export type { BoardDay, BoardJob } from './components/week-board.tsx';
