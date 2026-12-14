import { closeSideMenu, useSideMenuOpen } from '../sideMenuStore';
import SideMenu from './SideMenu';

/** Renders the one global drawer; any screen opens it with openSideMenu(). */
export default function SideMenuHost() {
  const open = useSideMenuOpen();
  return <SideMenu visible={open} onClose={closeSideMenu} />;
}
