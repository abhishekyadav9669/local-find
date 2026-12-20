import {Link} from 'react-router-dom';

export default function PageNavigation({children, brandTo = '/', brandLabel = 'Local Find.', sticky = false}) {
  return (
    <header className={`lf-nav-surface lf-page-nav${sticky ? ' lf-page-nav-sticky' : ''}`}>
      <nav className="lf-page-nav-inner" aria-label="Page navigation">
        <Link to={brandTo} className="lf-nav-brand">{brandLabel}</Link>
        {children && <div className="lf-nav-actions">{children}</div>}
      </nav>
    </header>
  );
}
