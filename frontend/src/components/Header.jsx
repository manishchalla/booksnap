import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { BookOpen, Camera, Library } from 'lucide-react';
import { Button } from '@/components/ui/button';

const Header = () => {
  console.log('Header component rendering');
  const location = useLocation();
  
  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background">
      <div className="container mx-auto px-4 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2">
          <BookOpen className="w-6 h-6 text-primary" />
          <span className="text-xl font-bold text-primary">BookSnap</span>
        </Link>

        <nav className="flex items-center gap-4">
          <Button
            variant={location.pathname === '/' ? 'default' : 'ghost'}
            asChild
          >
            <Link to="/">
              <Camera className="w-4 h-4 mr-2" />
              Scan
            </Link>
          </Button>
          
          <Button
            variant={location.pathname === '/library' ? 'default' : 'ghost'}
            asChild
          >
            <Link to="/library">
              <Library className="w-4 h-4 mr-2" />
              Library
            </Link>
          </Button>
        </nav>
      </div>
    </header>
  );
};

export default Header;