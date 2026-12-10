import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TarlBookmarkButtonComponent } from './tarl-bookmark-button.component';
import { Store } from '@ngrx/store';
import { BehaviorSubject } from 'rxjs';

describe('TarlBookmarkButtonComponent', () => {
  let component: TarlBookmarkButtonComponent;
  let fixture: ComponentFixture<TarlBookmarkButtonComponent>;

  const mockModuleParameters = {
    talisAspire: {
      baseUrl: 'https://test.rl.talis.com/',
      httpBaseUrl: 'http://test.library.ac.uk/',
      mmsIdInstitutionCode: 1234,
      relatedListsDisplayLabel: 'Cited on reading lists:',
      displayBookmarkThisButton: true,
      bookmarkThisTitleAttribute: 'bookmark this item to reading lists',
      bookmarkThisButtonText: 'Send To Reading Lists',
    },
  };

  const mockSearchResultWithMMS = {
    pnx: {
      display: {
        mms: ['9912345678901234'], // Matches institution code 1234
      },
      addata: {
        atitle: ['Test Article'],
        jtitle: ['Test Journal'],
        au: ['Test Author'],
        issn: ['1234-5678'],
      },
    },
  };

  const mockSearchResultWithoutMMS = {
    pnx: {
      display: {
        mms: ['9956789012345678'] // Different institution code, won't match
      },
      addata: {
        atitle: ['Test Article'],
        jtitle: ['Test Journal'],
        au: ['Test Author'],
        date: ['2021-01-01'],
        issn: ['1234-5678'],
        doi: ['10.1234/test']
      }
    }
  };

  const mockSearchResultNoData = {
    pnx: {}
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TarlBookmarkButtonComponent],
      providers: [
        { provide: 'MODULE_PARAMETERS', useValue: mockModuleParameters },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TarlBookmarkButtonComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  describe('when displayButton is false', () => {
    it('should not create bookmarkable items', () => {
      const disabledParams = {
        talisAspire: {
          ...mockModuleParameters.talisAspire,
          displayBookmarkThisButton: false,
        },
      };
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [TarlBookmarkButtonComponent],
        providers: [{ provide: 'MODULE_PARAMETERS', useValue: disabledParams }],
      });
      fixture = TestBed.createComponent(TarlBookmarkButtonComponent);
      component = fixture.componentInstance;
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };

      component.ngOnInit();

      expect(component.bookmarkableItems.length).toBe(0);
    });
  });

  describe('when hostComponent has no searchResult', () => {
    it('should not create bookmarkable items', () => {
      component['hostComponent'] = {};

      component.ngOnInit();

      expect(component.bookmarkableItems.length).toBe(0);
    });
  });

  describe('when MMS ID is found', () => {
    it('should create bookmarkable item with bibid parameter', () => {
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };

      component.ngOnInit();

      expect(component.bookmarkableItems.length).toBe(1);
      expect(component.bookmarkableItems[0].url).toContain('bibid=9912345678901234');
      expect(component.bookmarkableItems[0].url).toContain('bookmarklet.html');
    });

    it('should use configured button text and title', () => {
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };

      component.ngOnInit();

      expect(component.bookmarkableItems[0].actionText).toBe(
        'Send To Reading Lists',
      );
      expect(component.bookmarkableItems[0].title).toBe(
        'bookmark this item to reading lists',
      );
    });
  });

  describe('when no MMS ID is found', () => {
    it('should create bookmarkable item with OpenURL parameters', () => {
      component['hostComponent'] = { searchResult: mockSearchResultWithoutMMS };

      component.ngOnInit();

      expect(component.bookmarkableItems.length).toBe(1);
      expect(component.bookmarkableItems[0].url).toContain('bookmarklet.html?');
      expect(component.bookmarkableItems[0].url).toContain('rft.atitle=');
      expect(component.bookmarkableItems[0].url).not.toContain('bibid=');
    });

    it('should include addata fields in OpenURL', () => {
      component['hostComponent'] = { searchResult: mockSearchResultWithoutMMS };

      component.ngOnInit();

      const url = component.bookmarkableItems[0].url;
      expect(url).toContain('rft.atitle=Test%20Article');
      expect(url).toContain('rft.jtitle=Test%20Journal');
      expect(url).toContain('rft.au=Test%20Author');
      expect(url).toContain('rft.issn=1234-5678');
    });
  });

  describe('when no MMS ID or addata is found', () => {
    it('should not create bookmarkable items', () => {
      component['hostComponent'] = { searchResult: mockSearchResultNoData };

      component.ngOnInit();

      expect(component.bookmarkableItems.length).toBe(0);
    });
  });

  describe('per-view visibility', () => {
    function createIn(wrapperTag: string, params: any) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [TarlBookmarkButtonComponent],
        providers: [{ provide: 'MODULE_PARAMETERS', useValue: params }],
      });
      fixture = TestBed.createComponent(TarlBookmarkButtonComponent);
      component = fixture.componentInstance;
      const wrapper = document.createElement(wrapperTag);
      document.body.appendChild(wrapper);
      wrapper.appendChild(fixture.nativeElement);
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };
      return wrapper;
    }

    afterEach(() => {
      document
        .querySelectorAll('nde-search-results-container, nde-full-display-container')
        .forEach((n) => n.remove());
    });

    it('shows the button in both views for a legacy config without per-view settings', () => {
      createIn('nde-search-results-container', mockModuleParameters);
      component.ngOnInit();
      expect(component.view).toBe('searchResults');
      expect(component.displayButton).toBe(true);
      expect(component.bookmarkableItems.length).toBe(1);

      createIn('nde-full-display-container', mockModuleParameters);
      component.ngOnInit();
      expect(component.view).toBe('fullDisplay');
      expect(component.displayButton).toBe(true);
      expect(component.bookmarkableItems.length).toBe(1);
    });

    it('hides the button in search results only when configured', () => {
      const params = {
        talisAspire: {
          ...mockModuleParameters.talisAspire,
          displayBookmarkThisButtonOnSearchResults: false,
        },
      };
      createIn('nde-search-results-container', params);
      fixture.detectChanges();
      expect(component.displayButton).toBe(false);
      expect(fixture.nativeElement.querySelectorAll('button').length).toBe(0);

      createIn('nde-full-display-container', params);
      fixture.detectChanges();
      expect(component.displayButton).toBe(true);
      expect(fixture.nativeElement.querySelectorAll('button').length).toBe(1);
    });

    it('hides the button in full display only when configured', () => {
      const params = {
        talisAspire: {
          ...mockModuleParameters.talisAspire,
          displayBookmarkThisButtonOnFullDisplay: false,
        },
      };
      createIn('nde-full-display-container', params);
      fixture.detectChanges();
      expect(component.displayButton).toBe(false);
      expect(fixture.nativeElement.querySelectorAll('button').length).toBe(0);

      createIn('nde-search-results-container', params);
      fixture.detectChanges();
      expect(component.displayButton).toBe(true);
      expect(fixture.nativeElement.querySelectorAll('button').length).toBe(1);
    });

    it('does not rebuild on record navigation when hidden for this view', () => {
      const params = {
        talisAspire: {
          ...mockModuleParameters.talisAspire,
          displayBookmarkThisButtonOnSearchResults: false,
        },
      };
      createIn('nde-search-results-container', params);
      component.ngOnInit();
      component['hostComponent'].searchResult = mockSearchResultWithoutMMS;
      component.ngDoCheck();
      expect(component.bookmarkableItems.length).toBe(0);
    });
  });

  describe('user-based visibility', () => {
    const guestState = { user: { isLoggedIn: false, decodedJwt: { userGroup: 'GUEST' } } };
    const staffState = { user: { isLoggedIn: true, decodedJwt: { userGroup: 'STAFF' } } };
    const studentState = { user: { isLoggedIn: true, decodedJwt: { userGroup: 'STUDENT' } } };

    function createWithStore(params: any, store: any) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [TarlBookmarkButtonComponent],
        providers: [
          { provide: 'MODULE_PARAMETERS', useValue: params },
          ...(store === undefined ? [] : [{ provide: Store, useValue: store }]),
        ],
      });
      fixture = TestBed.createComponent(TarlBookmarkButtonComponent);
      component = fixture.componentInstance;
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };
    }

    afterEach(() => sessionStorage.removeItem('primoExploreJwt'));

    it('shows to everyone when no user restriction is configured, without touching the store', () => {
      const state$ = new BehaviorSubject(guestState);
      spyOn(state$, 'pipe').and.callThrough();
      createWithStore(mockModuleParameters, state$);
      component.ngOnInit();
      expect(component.displayButton).toBe(true);
      expect(state$.pipe).not.toHaveBeenCalled();
    });

    it('requireLogin hides from guests and reacts to sign-in from the store', () => {
      const state$ = new BehaviorSubject<any>(guestState);
      createWithStore({ talisAspire: { ...mockModuleParameters.talisAspire, bookmarkThisButtonRequireLogin: true } }, state$);
      fixture.detectChanges();
      expect(component.displayButton).toBe(false);
      expect(fixture.nativeElement.querySelectorAll('button').length).toBe(0);

      state$.next(studentState);
      fixture.detectChanges();
      expect(component.displayButton).toBe(true);
      expect(fixture.nativeElement.querySelectorAll('button').length).toBe(1);
    });

    it('user groups restrict to the configured Alma groups', () => {
      const state$ = new BehaviorSubject<any>(studentState);
      createWithStore({ talisAspire: { ...mockModuleParameters.talisAspire, bookmarkThisButtonUserGroups: 'STAFF, FACULTY' } }, state$);
      component.ngOnInit();
      expect(component.displayButton).toBe(false);

      state$.next(staffState);
      expect(component.displayButton).toBe(true);
    });

    it('falls back to the session JWT when the store is unavailable', () => {
      const payload = btoa(JSON.stringify({ userGroup: 'GUEST' }));
      sessionStorage.setItem('primoExploreJwt', `h.${payload}.s`);
      createWithStore({ talisAspire: { ...mockModuleParameters.talisAspire, bookmarkThisButtonRequireLogin: true } }, null);
      component.ngOnInit();
      expect(component.user.source).toBe('sessionStorage');
      expect(component.displayButton).toBe(false);
    });

    it('fails open when neither the store nor the session JWT is usable', () => {
      spyOn(console, 'warn');
      createWithStore({ talisAspire: { ...mockModuleParameters.talisAspire, bookmarkThisButtonRequireLogin: true, bookmarkThisButtonUserGroups: ['STAFF'] } }, null);
      component.ngOnInit();
      expect(component.user.source).toBe('none');
      expect(component.displayButton).toBe(true);
      expect(console.warn).toHaveBeenCalled();
    });

    it('fails open when the store has an unexpected shape', () => {
      createWithStore({ talisAspire: { ...mockModuleParameters.talisAspire, bookmarkThisButtonRequireLogin: true } }, new BehaviorSubject({ somethingElse: 1 }));
      component.ngOnInit();
      expect(component.displayButton).toBe(true);
    });

    it('fails open when the store throws', () => {
      spyOn(console, 'warn');
      createWithStore({ talisAspire: { ...mockModuleParameters.talisAspire, bookmarkThisButtonRequireLogin: true } }, { pipe: () => { throw new Error('boom'); } });
      component.ngOnInit();
      expect(component.displayButton).toBe(true);
    });

    it('logs decisions to the console when debug is on', () => {
      spyOn(console, 'log');
      createWithStore({ talisAspire: { ...mockModuleParameters.talisAspire, bookmarkThisButtonRequireLogin: true, debug: true } }, new BehaviorSubject(guestState));
      component.ngOnInit();
      expect(console.log).toHaveBeenCalledWith(jasmine.stringMatching(/Talis Aspire bookmark button/), jasmine.objectContaining({ displayButton: false }));
    });

    it('unsubscribes from the store on destroy', () => {
      const state$ = new BehaviorSubject<any>(guestState);
      createWithStore({ talisAspire: { ...mockModuleParameters.talisAspire, bookmarkThisButtonRequireLogin: true } }, state$);
      component.ngOnInit();
      component.ngOnDestroy();
      state$.next(staffState);
      expect(component.displayButton).toBe(false);
    });
  });

  describe('ngDoCheck', () => {
    it('should rebuild bookmark URL when Primo swaps in a new record', () => {
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };
      component.ngOnInit();
      expect(component.bookmarkableItems[0].url).toContain('bibid=9912345678901234');

      const nextRecord = {
        pnx: { display: { mms: ['9998765432101234'] } },
      };
      component['hostComponent'].searchResult = nextRecord;
      component.ngDoCheck();

      expect(component.bookmarkableItems.length).toBe(1);
      expect(component.bookmarkableItems[0].url).toContain('bibid=9998765432101234');
      expect(component.bookmarkableItems[0].url).not.toContain('9912345678901234');
    });

    it('should clear stale items when the new record has no identifiers', () => {
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };
      component.ngOnInit();
      expect(component.bookmarkableItems.length).toBe(1);

      component['hostComponent'].searchResult = mockSearchResultNoData;
      component.ngDoCheck();

      expect(component.bookmarkableItems.length).toBe(0);
    });

    it('should not rebuild when the record has not changed', () => {
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };
      component.ngOnInit();
      const items = component.bookmarkableItems;

      component.ngDoCheck();

      expect(component.bookmarkableItems).toBe(items);
    });

    it('should do nothing when config failed to load', () => {
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };
      // ngOnInit not called, so config is undefined
      component.ngDoCheck();

      expect(component.bookmarkableItems.length).toBe(0);
    });
  });

  describe('onBookmarkClick', () => {
    it('should be defined and callable', () => {
      // Just verify the method exists
      expect(component.onBookmarkClick).toBeDefined();
      expect(typeof component.onBookmarkClick).toBe('function');
    });
  });

  describe('button rendering', () => {
    it('should not render buttons when displayButton is false', () => {
      const disabledParams = {
        talisAspire: {
          ...mockModuleParameters.talisAspire,
          displayBookmarkThisButton: false,
        },
      };
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        imports: [TarlBookmarkButtonComponent],
        providers: [{ provide: 'MODULE_PARAMETERS', useValue: disabledParams }],
      });
      fixture = TestBed.createComponent(TarlBookmarkButtonComponent);
      component = fixture.componentInstance;
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };

      fixture.detectChanges();

      const buttons = fixture.nativeElement.querySelectorAll('button');
      expect(buttons.length).toBe(0);
    });

    it('should render button when bookmarkable items exist', () => {
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };

      fixture.detectChanges();

      const buttons = fixture.nativeElement.querySelectorAll('button');
      expect(buttons.length).toBe(1);
    });

    it('should render button with correct text', () => {
      component['hostComponent'] = { searchResult: mockSearchResultWithMMS };

      fixture.detectChanges();

      const button = fixture.nativeElement.querySelector('button');
      expect(button.textContent.trim()).toBe('Send To Reading Lists');
    });

    it('should render multiple buttons for multiple MMS IDs', () => {
      const multiMMSResult = {
        pnx: {
          display: {
            mms: ['9912345678901234', '9998765432101234'], // Two matching MMS IDs ending in 1234
          },
        },
      };
      component['hostComponent'] = { searchResult: multiMMSResult };
      component.ngOnInit();
      fixture.detectChanges();

      const buttons = fixture.nativeElement.querySelectorAll('button');
      expect(buttons.length).toBe(2);
    });
  });
});

