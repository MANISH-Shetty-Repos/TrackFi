import { NgIf, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, effect, inject, OnInit, signal, Type } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenu, MatMenuItem, MatMenuTrigger } from '@angular/material/menu';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatToolbarModule } from '@angular/material/toolbar';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { WindowService } from '@core/services/window.service';
import { defaultExpenseCategories, defaultExpenseTypes } from '@shared/constants/expense-constants';
import { ResponsiveService } from '@shared/services/responsive.service';
import firebase from 'firebase/compat/app';
import { filter, switchMap } from 'rxjs';
import { UserDataRecord } from '../../interfaces/user-data-record';
import { UserDetails } from '../../interfaces/user-details';
import { AuthService } from '../../services/auth.service';
import { DatabaseService } from '../../services/database.service';
import { ExpenseDataService } from '../../services/expense-data.service';
import { UserService } from '../../services/user.service';
import { PageHeaderComponent } from '../page-header/page-header.component';
import { UserDetailsComponent } from '../user-details/user-details.component';

@Component({
  selector: 'app-layout',
  templateUrl: './layout.component.html',
  styleUrl: './layout.component.scss',
  standalone: true,
  imports: [
    MatToolbarModule,
    MatButtonModule,
    MatSidenavModule,
    MatListModule,
    MatIconModule,
    NgTemplateOutlet,
    RouterLinkActive,
    RouterLink,
    PageHeaderComponent,
    MatMenu,
    MatMenuTrigger,
    MatMenuItem,
    NgIf,
  ],
})
export class LayoutComponent implements OnInit {
  readonly dialog = inject(MatDialog);

  userService: UserService = inject(UserService);
  user = this.userService.currentUser;
  name: UserDetails | undefined;
  breakpointObserver = inject(ResponsiveService);
  isHandset = this.breakpointObserver.isHandset;
  fixedContainer = false;
  isCompactMenuEnabled = signal(false);

  private authService: AuthService = inject(AuthService);
  private databaseService: DatabaseService = inject(DatabaseService);
  private dataService: ExpenseDataService = inject(ExpenseDataService);
  private userEffect = effect(() => {
    if (this.userService.getUser()) {
      this.getAllUserDetails();
    }
  });
  private router: Router = inject(Router);
  private route: ActivatedRoute = inject(ActivatedRoute);
  private destroyRef: DestroyRef = inject(DestroyRef);
  private snackBar: MatSnackBar = inject(MatSnackBar);
  private isFirstRun = true;
  private readonly windowService = inject(WindowService);
  private iconsOnlyEffect = effect(() => {
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const isIconsOnly = this.isCompactMenuEnabled();
    if (this.isFirstRun) {
      this.isFirstRun = false;
      return;
    }
    setTimeout(() => {
      this.windowService.dispatchResizeEvent();
    }, 100);
  });

  ngOnInit(): void {
    this.router.events
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        filter((event) => event instanceof NavigationEnd),
        switchMap(() => (this.route.firstChild ? this.route.firstChild.data : this.route.data)),
      )
      .subscribe((data: Record<string, string | Type<unknown>>) => {
        this.fixedContainer = Boolean(data['fixedContainer']);
      });
  }

  logout() {
    this.authService.signOut().then(() => {
      this.userService.setUser(undefined);
      this.dataService.setExpensesData([]);
      this.dataService.setTimeFrameFilter(undefined);
      this.dataService.setFilesImported([]);
      this.dataService.setCategoriesSignal([...defaultExpenseCategories]);
      this.dataService.setExpenseSourcesData([...defaultExpenseTypes]);
    });
  }

  menuClick(drawer: MatSidenav) {
    if (this.isHandset()) {
      drawer.toggle();
    }
  }

  toggleIconsOnly() {
    this.isCompactMenuEnabled.set(!this.isCompactMenuEnabled());
  }

  openUserDetails() {
    const dialogRef = this.dialog.open(UserDetailsComponent);

    dialogRef.afterClosed().subscribe((result) => {
      if (result) {
        this.getAllUserDetails();
        this.snackBar.open('Profile update saved successfully!', '', { duration: 2000 });
      }
    });
  }

  private getAllUserDetails() {
    const user = this.userService.getUser();
    if (!user || !user.uid) return;

    const processData = (userId: string, data: UserDataRecord) => {
      this.userService.setUserId(userId);
      this.userService.setUserDetails({ 
        firstName: data['firstName'] ?? '', 
        lastName: data['lastName'] ?? '' 
      });
      
      const categories = data['categories'] ?? {};
      const sourceTypes = data['types'] ?? {};
      const importFiles = data['filesImported'] ?? {};
      
      const categoriesList = Object.keys(categories).map((key) => categories[(key as keyof typeof categories)]) as string[];
      const sourceTypesList = Object.keys(sourceTypes).map((key) => sourceTypes[(key as keyof typeof sourceTypes)]) as string[];
      const filesImported = Object.keys(importFiles ?? {}).map((key) => importFiles[(key as keyof typeof importFiles)]) as string[];
      
      this.dataService.setCategoriesSignal(categoriesList.length ? categoriesList : [...defaultExpenseCategories]);
      this.dataService.setExpenseSourcesData(sourceTypesList.length ? sourceTypesList : [...defaultExpenseTypes]);
      this.dataService.setFilesImported(filesImported ?? []);
    };

    const applyDefaults = (userId: string) => {
      console.warn('User data not found, applying defaults for uid:', userId);
      this.userService.setUserId(userId);
      this.userService.setUserDetails({ firstName: user.email?.split('@')[0] ?? 'User', lastName: '' });
      this.dataService.setCategoriesSignal([...defaultExpenseCategories]);
      this.dataService.setExpenseSourcesData([...defaultExpenseTypes]);
      this.dataService.setFilesImported([]);
    };

    this.databaseService
      .getUserDetailsById(user.uid)
      .then((jsonData: firebase.database.DataSnapshot) => {
        const data = (jsonData.toJSON() ?? {}) as UserDataRecord;
        
        if (!data || Object.keys(data).length === 0) {
          // If not found by UID, potentially fallback to email search
          if (user.email) {
            this.databaseService.getUserDetails(user.email).then((emailSnap: firebase.database.DataSnapshot) => {
              const emailData = (emailSnap.toJSON() ?? {}) as Record<string, UserDataRecord>;
              if (emailData && Object.keys(emailData).length > 0) {
                 const legacyUserId = Object.keys(emailData)[0];
                 processData(legacyUserId, emailData[legacyUserId]);
              } else {
                 applyDefaults(user.uid);
              }
            }).catch(() => applyDefaults(user.uid));
          } else {
            applyDefaults(user.uid);
          }
          return;
        }
        
        processData(user.uid, data);
      })
      .catch((error) => {
        console.error('Error fetching user details:', error);
        applyDefaults(user.uid);
      });
  }
}
