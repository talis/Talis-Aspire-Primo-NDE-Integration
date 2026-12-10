import {
  Component,
  Input,
  OnInit,
  DoCheck,
  OnDestroy,
  ElementRef,
  Inject,
  Optional,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { MatButtonModule } from '@angular/material/button';
import { Store } from '@ngrx/store';
import { Subscription } from 'rxjs';
import { distinctUntilChanged, map } from 'rxjs/operators';
import {
  getTalisAspireConfig,
  TalisAspireConfig,
  extractMmsIds,
  buildOpenUrlParams,
  detectPrimoView,
  shouldDisplayBookmarkButton,
  PrimoView,
} from '../talis-aspire.config';
import {
  PrimoUserContext,
  UNKNOWN_USER_CONTEXT,
  sameUserContext,
  shouldDisplayForUser,
  userContextFromSessionStorage,
  userContextFromState,
} from '../primo-user';

interface BookmarkableItem {
  url: string;
  title: string;
  actionText: string;
}

@Component({
  selector: 'custom-tarl-bookmark-button',
  standalone: true,
  imports: [CommonModule, MatButtonModule],
  templateUrl: './tarl-bookmark-button.component.html',
  styleUrl: './tarl-bookmark-button.component.scss',
})
export class TarlBookmarkButtonComponent
  implements OnInit, DoCheck, OnDestroy
{
  @Input() private hostComponent!: any; // Provided by Primo NDE

  bookmarkableItems: BookmarkableItem[] = [];
  displayButton = true;
  // Which Primo view this instance was rendered in (search results or full
  // display). Determined once in ngOnInit; record navigation stays in-view.
  view: PrimoView = 'unknown';
  // What we know about the signed-in user; updated live from the shell store.
  user: PrimoUserContext = UNKNOWN_USER_CONTEXT;
  private config!: TalisAspireConfig;
  private viewAllowed = true;
  private userAllowed = true;
  private userSubscription?: Subscription;

  // Tracks the last searchResult we built bookmark URLs for, so we can detect
  // when Primo swaps in a different record (see ngDoCheck).
  private lastSearchResult: unknown;

  constructor(
    private elementRef: ElementRef<HTMLElement>,
    @Optional() @Inject('MODULE_PARAMETERS') private moduleParameters: any,
    // The Primo NDE shell's NgRx store. Optional so the component still works
    // (showing the button to everyone) if the store cannot be injected.
    @Optional() private store: Store<any> | null,
  ) {}

  ngOnInit(): void {
    // Load configuration from MODULE_PARAMETERS
    try {
      this.config = getTalisAspireConfig(this.moduleParameters);
      this.view = detectPrimoView(this.elementRef?.nativeElement);
      this.viewAllowed = shouldDisplayBookmarkButton(this.config, this.view);
    } catch (error) {
      console.error('Failed to load Talis Aspire configuration:', error);
      this.displayButton = false;
      return;
    }

    if (!this.viewAllowed) {
      this.displayButton = false;
      this.debugLog('hidden for view', { view: this.view });
      return;
    }

    this.watchUser();

    // Initial build for the record present when the component is created.
    this.lastSearchResult = this.hostComponent?.searchResult;
    this.buildBookmarkableItems();
  }

  ngOnDestroy(): void {
    this.userSubscription?.unsubscribe();
  }

  /**
   * Keep `userAllowed` in step with the signed-in user. Prefers the shell
   * store (reacts to sign-in/out without a reload) and falls back to the JWT
   * in sessionStorage. If neither is readable the button stays visible.
   */
  private watchUser(): void {
    const restricted =
      (this.config.bookmarkThisButtonRequireLogin ?? false) ||
      (this.config.bookmarkThisButtonUserGroups?.length ?? 0) > 0;
    if (!restricted) {
      this.applyUser(UNKNOWN_USER_CONTEXT);
      return;
    }

    try {
      if (this.store && typeof this.store.pipe === 'function') {
        this.userSubscription = this.store
          .pipe(
            map((state: any) => userContextFromState(state)),
            distinctUntilChanged(sameUserContext),
          )
          .subscribe({
            next: (user) => this.applyUser(user),
            error: (error) => {
              console.warn(
                'Talis Aspire: could not read user from Primo store, showing bookmark button to everyone',
                error,
              );
              this.applyUser(userContextFromSessionStorage());
            },
          });
        if (this.user.source !== 'none') {
          return;
        }
      }
    } catch (error) {
      console.warn(
        'Talis Aspire: error subscribing to Primo store, falling back to session JWT',
        error,
      );
    }

    // Store absent or gave nothing synchronously: use the session JWT if we
    // have it, otherwise stay permissive until the store emits.
    const fromSession = userContextFromSessionStorage();
    if (fromSession.source !== 'none' || !this.userSubscription) {
      this.applyUser(fromSession);
    }
  }

  private applyUser(user: PrimoUserContext): void {
    this.user = user;
    this.userAllowed = shouldDisplayForUser(this.config, user);
    this.displayButton = this.viewAllowed && this.userAllowed;
    const restricted =
      (this.config.bookmarkThisButtonRequireLogin ?? false) ||
      (this.config.bookmarkThisButtonUserGroups?.length ?? 0) > 0;
    if (restricted && user.source === 'none') {
      console.warn(
        'Talis Aspire: user login state/group unknown, showing bookmark button to everyone',
      );
    }
    this.debugLog('user evaluated', {
      view: this.view,
      user,
      requireLogin: this.config.bookmarkThisButtonRequireLogin,
      userGroups: this.config.bookmarkThisButtonUserGroups,
      displayButton: this.displayButton,
    });
  }

  private debugLog(message: string, details: unknown): void {
    if (this.config?.debug) {
      console.log(`[Talis Aspire bookmark button] ${message}`, details);
    }
  }

  ngDoCheck(): void {
    // Primo reuses this component instance when the user navigates between
    // records in full display (e.g. the next/previous record buttons). It does
    // not re-bind the hostComponent input, so ngOnChanges never fires; instead
    // it reassigns hostComponent.searchResult to a new record object. Detect
    // that reference change and rebuild the bookmark URLs for the new record.
    if (!this.config || !this.displayButton) {
      return;
    }
    const currentSearchResult = this.hostComponent?.searchResult;
    if (currentSearchResult !== this.lastSearchResult) {
      this.lastSearchResult = currentSearchResult;
      this.buildBookmarkableItems();
    }
  }

  private buildBookmarkableItems(): void {
    // Clear any items carried over from the previously displayed record.
    this.bookmarkableItems = [];

    // Get search result from host component
    const item = this.hostComponent?.searchResult;
    if (!item) {
      return;
    }

    // Extract MMS IDs for this item
    const mmsIds = extractMmsIds(item, this.config.mmsIdInstitutionCode);

    if (mmsIds.length > 0) {
      // Create bookmarkable items for each MMS ID
      this.bookmarkableItems = mmsIds.map((mmsId) => ({
        url: `${this.config.baseUrl}ui/forms/bookmarklet.html?bibid=${mmsId}`,
        title: this.config.bookmarkThisTitleAttribute!,
        actionText: this.config.bookmarkThisButtonText!,
      }));
    } else {
      // No MMS ID found, try to build OpenURL from addata
      const addata = item?.pnx?.addata;
      if (addata) {
        const openUrlParams = buildOpenUrlParams(addata);
        if (openUrlParams) {
          this.bookmarkableItems = [
            {
              url: `${this.config.baseUrl}ui/forms/bookmarklet.html?${openUrlParams}`,
              title: this.config.bookmarkThisTitleAttribute!,
              actionText: this.config.bookmarkThisButtonText!,
            },
          ];
        }
      }
    }
  }

  onBookmarkClick(url: string): void {
    window.location.href = url;
  }
}
