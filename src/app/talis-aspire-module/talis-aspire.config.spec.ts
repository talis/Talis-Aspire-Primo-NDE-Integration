import { getTalisAspireConfig, TALIS_ASPIRE_DEFAULTS, shouldDisplayBookmarkButton, detectPrimoView, coerceStringList } from './talis-aspire.config';

describe('talis-aspire.config', () => {
  describe('getTalisAspireConfig', () => {
    it('should throw error when MODULE_PARAMETERS is missing', () => {
      expect(() => getTalisAspireConfig(null)).toThrowError('Talis Aspire configuration missing');
      expect(() => getTalisAspireConfig({})).toThrowError('Talis Aspire configuration missing');
    });

    it('should throw error when baseUrl is missing', () => {
      const params = {
        talisAspire: {
          mmsIdInstitutionCode: 1234
        }
      };
      expect(() => getTalisAspireConfig(params)).toThrowError('Talis Aspire baseUrl is required in configuration');
    });

    it('should throw error when mmsIdInstitutionCode is missing', () => {
      const params = {
        talisAspire: {
          baseUrl: 'https://test.rl.talis.com/'
        }
      };
      expect(() => getTalisAspireConfig(params)).toThrowError('Talis Aspire mmsIdInstitutionCode is required in configuration');
    });

    it('should auto-derive httpBaseUrl from baseUrl when not provided', () => {
      const params = {
        talisAspire: {
          baseUrl: 'https://test.rl.talis.com/',
          mmsIdInstitutionCode: 1234
        }
      };

      const config = getTalisAspireConfig(params);

      expect(config.httpBaseUrl).toBe('http://test.rl.talis.com/');
      expect(config.baseUrl).toBe('https://test.rl.talis.com/');
    });

    it('should use provided httpBaseUrl when specified', () => {
      const params = {
        talisAspire: {
          baseUrl: 'https://test.rl.talis.com/',
          httpBaseUrl: 'http://lists.library.test.ac.uk/',
          mmsIdInstitutionCode: 1234
        }
      };

      const config = getTalisAspireConfig(params);

      expect(config.httpBaseUrl).toBe('http://lists.library.test.ac.uk/');
      expect(config.baseUrl).toBe('https://test.rl.talis.com/');
    });

    it('should apply default values for optional fields', () => {
      const params = {
        talisAspire: {
          baseUrl: 'https://test.rl.talis.com/',
          mmsIdInstitutionCode: 1234
        }
      };

      const config = getTalisAspireConfig(params);

      expect(config.relatedListsDisplayLabel).toBe(TALIS_ASPIRE_DEFAULTS.relatedListsDisplayLabel);
      expect(config.displayBookmarkThisButton).toBe(TALIS_ASPIRE_DEFAULTS.displayBookmarkThisButton);
      expect(config.displayBookmarkThisButtonOnSearchResults).toBe(true);
      expect(config.displayBookmarkThisButtonOnFullDisplay).toBe(true);
      expect(config.bookmarkThisTitleAttribute).toBe(TALIS_ASPIRE_DEFAULTS.bookmarkThisTitleAttribute);
      expect(config.bookmarkThisButtonText).toBe(TALIS_ASPIRE_DEFAULTS.bookmarkThisButtonText);
    });

    it('should use custom values when provided for optional fields', () => {
      const params = {
        talisAspire: {
          baseUrl: 'https://test.rl.talis.com/',
          mmsIdInstitutionCode: 1234,
          relatedListsDisplayLabel: 'Custom Label',
          displayBookmarkThisButton: false,
          displayBookmarkThisButtonOnSearchResults: false,
          displayBookmarkThisButtonOnFullDisplay: false,
          bookmarkThisTitleAttribute: 'Custom Tooltip',
          bookmarkThisButtonText: 'Custom Button'
        }
      };

      const config = getTalisAspireConfig(params);

      expect(config.relatedListsDisplayLabel).toBe('Custom Label');
      expect(config.displayBookmarkThisButton).toBe(false);
      expect(config.displayBookmarkThisButtonOnSearchResults).toBe(false);
      expect(config.displayBookmarkThisButtonOnFullDisplay).toBe(false);
      expect(config.bookmarkThisTitleAttribute).toBe('Custom Tooltip');
      expect(config.bookmarkThisButtonText).toBe('Custom Button');
    });

    it('should handle baseUrl without trailing slash when auto-deriving httpBaseUrl', () => {
      const params = {
        talisAspire: {
          baseUrl: 'https://test.rl.talis.com',
          mmsIdInstitutionCode: 1234
        }
      };

      const config = getTalisAspireConfig(params);

      expect(config.httpBaseUrl).toBe('http://test.rl.talis.com');
    });
  });

  describe('per-view bookmark button settings', () => {
    const base = { baseUrl: 'https://test.rl.talis.com/', mmsIdInstitutionCode: 1234 };

    it('should coerce string values from Alma for the per-view settings', () => {
      const config = getTalisAspireConfig({
        ...base,
        displayBookmarkThisButtonOnSearchResults: 'false',
        displayBookmarkThisButtonOnFullDisplay: 'true',
      });
      expect(config.displayBookmarkThisButtonOnSearchResults).toBe(false);
      expect(config.displayBookmarkThisButtonOnFullDisplay).toBe(true);
    });

    it('shouldDisplayBookmarkButton shows everywhere for a legacy config without per-view settings', () => {
      const config = getTalisAspireConfig(base);
      expect(shouldDisplayBookmarkButton(config, 'searchResults')).toBe(true);
      expect(shouldDisplayBookmarkButton(config, 'fullDisplay')).toBe(true);
      expect(shouldDisplayBookmarkButton(config, 'unknown')).toBe(true);
    });

    it('shouldDisplayBookmarkButton hides everywhere when the global switch is off', () => {
      const config = getTalisAspireConfig({
        ...base,
        displayBookmarkThisButton: false,
        displayBookmarkThisButtonOnSearchResults: true,
        displayBookmarkThisButtonOnFullDisplay: true,
      });
      expect(shouldDisplayBookmarkButton(config, 'searchResults')).toBe(false);
      expect(shouldDisplayBookmarkButton(config, 'fullDisplay')).toBe(false);
      expect(shouldDisplayBookmarkButton(config, 'unknown')).toBe(false);
    });

    it('shouldDisplayBookmarkButton honours the per-view switches', () => {
      const config = getTalisAspireConfig({
        ...base,
        displayBookmarkThisButtonOnSearchResults: false,
      });
      expect(shouldDisplayBookmarkButton(config, 'searchResults')).toBe(false);
      expect(shouldDisplayBookmarkButton(config, 'fullDisplay')).toBe(true);
      expect(shouldDisplayBookmarkButton(config, 'unknown')).toBe(true);
    });
  });

  describe('detectPrimoView', () => {
    it('detects full display from DOM ancestry', () => {
      const wrapper = document.createElement('nde-full-display-container');
      const el = document.createElement('div');
      wrapper.appendChild(el);
      expect(detectPrimoView(el, '/nde/search')).toBe('fullDisplay');
    });

    it('detects search results from DOM ancestry', () => {
      const wrapper = document.createElement('nde-search-results-container');
      const el = document.createElement('div');
      wrapper.appendChild(el);
      expect(detectPrimoView(el, '/nde/fulldisplay')).toBe('searchResults');
    });

    it('falls back to the route path when ancestry is inconclusive', () => {
      const el = document.createElement('div');
      expect(detectPrimoView(el, '/nde/fulldisplay')).toBe('fullDisplay');
      expect(detectPrimoView(el, '/nde/search')).toBe('searchResults');
      expect(detectPrimoView(null, '/nde/home')).toBe('unknown');
    });
  });

  describe('user restriction settings', () => {
    const base = { baseUrl: 'https://test.rl.talis.com/', mmsIdInstitutionCode: 1234 };

    it('defaults to no restriction and debug off', () => {
      const config = getTalisAspireConfig(base);
      expect(config.bookmarkThisButtonRequireLogin).toBe(false);
      expect(config.bookmarkThisButtonUserGroups).toEqual([]);
      expect(config.debug).toBe(false);
    });

    it('accepts an array of user groups', () => {
      const config = getTalisAspireConfig({ ...base, bookmarkThisButtonUserGroups: ['STAFF', 'FACULTY'] });
      expect(config.bookmarkThisButtonUserGroups).toEqual(['STAFF', 'FACULTY']);
    });

    it('accepts a comma-separated string of user groups as sent by Alma', () => {
      const config = getTalisAspireConfig({ ...base, bookmarkThisButtonUserGroups: ' STAFF, FACULTY ,,' });
      expect(config.bookmarkThisButtonUserGroups).toEqual(['STAFF', 'FACULTY']);
    });

    it('coerces string booleans for requireLogin and debug', () => {
      const config = getTalisAspireConfig({ ...base, bookmarkThisButtonRequireLogin: 'true', debug: 'true' });
      expect(config.bookmarkThisButtonRequireLogin).toBe(true);
      expect(config.debug).toBe(true);
    });

    it('coerceStringList ignores junk', () => {
      expect(coerceStringList(undefined)).toEqual([]);
      expect(coerceStringList(42)).toEqual([]);
      expect(coerceStringList(['A', 7, ' B '])).toEqual(['A', 'B']);
    });
  });
});
