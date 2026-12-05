import { useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { Bell, BookOpen, LogOut, Menu, Monitor, Moon, Settings, Sun, User } from 'lucide-react';
import { DropdownMenu } from 'radix-ui';
import { Avatar, Button, Tooltip } from '../ui/Primitives';
import { Breadcrumbs, SearchBar } from './Patterns';
import { useTheme } from '../../store/theme';
import { cn } from '../../lib/utils';

export function Brand({ compact = false }) {
  return (
    <Link to="/" className="ui-brand" aria-label="Commerce Exam Portal home">
      <span className="ui-brand-symbol">
        <BookOpen size={22} strokeWidth={1.75} />
      </span>
      {!compact && (
        <span>
          Commerce<span>EXAM PORTAL</span>
        </span>
      )}
    </Link>
  );
}
export function ThemeToggle() {
  const resolved = useTheme((state) => state.resolved);
  const setPreference = useTheme((state) => state.setPreference);
  return (
    <Tooltip content={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} mode`}>
      <Button
        variant="ghost"
        size="icon"
        aria-label={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} mode`}
        aria-pressed={resolved === 'dark'}
        onClick={() => setPreference(resolved === 'dark' ? 'light' : 'dark')}
      >
        {resolved === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
      </Button>
    </Tooltip>
  );
}
export function ThemePreference() {
  const preference = useTheme((state) => state.preference);
  const setPreference = useTheme((state) => state.setPreference);
  return (
    <fieldset className="ui-theme-options">
      <legend>Appearance</legend>
      {[
        ['light', 'Light', Sun],
        ['dark', 'Dark', Moon],
        ['system', 'System', Monitor],
      ].map(([value, label, Icon]) => (
        <label key={value}>
          <input
            type="radio"
            name="theme-preference"
            checked={preference === value}
            onChange={() => setPreference(value)}
          />
          <Icon size={18} aria-hidden="true" />
          <span>{label}</span>
        </label>
      ))}
    </fieldset>
  );
}
export function Sidebar({ items, footer, activePath, onNavigate, label = 'Administration' }) {
  return (
    <aside className="ui-sidebar" aria-label={label}>
      <Brand />
      <div className="ui-sidebar-label">{label}</div>
      <nav aria-label={label}>
        {items.map(({ to, label: itemLabel, icon: Icon, count }) => (
          <NavLink
            key={to}
            to={to}
            end
            aria-label={itemLabel}
            onClick={(event) => {
              if (onNavigate) {
                event.preventDefault();
                onNavigate(to);
              }
            }}
            className={({ isActive }) =>
              cn('ui-nav-link', (activePath ? activePath === to : isActive) && 'is-active')
            }
          >
            {Icon && <Icon size={19} aria-hidden="true" />}
            <span className="ui-nav-text">{itemLabel}</span>
            {count !== undefined && <small>{count}</small>}
          </NavLink>
        ))}
      </nav>
      {footer && <div className="ui-sidebar-footer">{footer}</div>}
    </aside>
  );
}
export function Topbar({
  breadcrumbs = [],
  user,
  onMenuClick,
  onNotifications,
  notificationCount = 0,
  onSignOut,
  showBrand = false,
  onSearch,
}) {
  const [search, setSearch] = useState('');
  return (
    <header className="ui-topbar">
      <div className="ui-topbar-leading">
        {onMenuClick && (
          <Button variant="ghost" size="icon" aria-label="Open navigation" onClick={onMenuClick}>
            <Menu size={21} />
          </Button>
        )}
        {showBrand ? <Brand /> : <Breadcrumbs items={breadcrumbs} />}
      </div>
      <div className="ui-topbar-actions">
        {onSearch && (
          <SearchBar
            value={search}
            onChange={setSearch}
            onSearch={onSearch}
            placeholder="Search your workspace…"
            label="Search workspace"
            className="ui-topbar-search"
          />
        )}
        <ThemeToggle />
        {onNotifications && (
          <Tooltip content="Notifications">
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Notifications${notificationCount ? `, ${notificationCount} unread` : ''}`}
              onClick={onNotifications}
            >
              <Bell size={20} />
              {notificationCount > 0 && (
                <span className="ui-notification-count">
                  {notificationCount > 9 ? '9+' : notificationCount}
                </span>
              )}
            </Button>
          </Tooltip>
        )}
        {user && (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button type="button" className="ui-profile-trigger" aria-label="Open profile menu">
                <Avatar name={user.name} size="sm" />
                <span>{user.name}</span>
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content className="cep ui-menu" align="end" sideOffset={12}>
                <DropdownMenu.Label className="ui-menu-label">{user.name}</DropdownMenu.Label>
                <DropdownMenu.Item asChild>
                  <Link className="ui-menu-item" to={user.profilePath || '/profile'}>
                    <User size={16} />
                    My profile
                  </Link>
                </DropdownMenu.Item>
                <DropdownMenu.Item asChild>
                  <Link className="ui-menu-item" to={user.settingsPath || '/profile'}>
                    <Settings size={16} />
                    Settings
                  </Link>
                </DropdownMenu.Item>
                {onSignOut && (
                  <>
                    <DropdownMenu.Separator className="ui-menu-separator" />
                    <DropdownMenu.Item className="ui-menu-item ui-danger-text" onSelect={onSignOut}>
                      <LogOut size={16} />
                      Sign out
                    </DropdownMenu.Item>
                  </>
                )}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>
    </header>
  );
}
export function MobileBottomNav({ items, activePath, onNavigate }) {
  return (
    <nav className="ui-mobile-nav" aria-label="Mobile navigation">
      {items.map(({ to, label, mobileLabel, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          end
          aria-label={label}
          onClick={(event) => {
            if (onNavigate) {
              event.preventDefault();
              onNavigate(to);
            }
          }}
          className={({ isActive }) =>
            cn((activePath ? activePath === to : isActive) && 'is-active')
          }
        >
          {Icon && <Icon size={21} aria-hidden="true" />}
          <span>{mobileLabel || label}</span>
        </NavLink>
      ))}
    </nav>
  );
}
