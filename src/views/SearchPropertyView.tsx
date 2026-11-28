import React, { useState, useMemo } from 'react';
import { Property, User, SponsorAd } from '../types';
import { SponsorAdBanner } from '../components/SponsorAdBanner';
import {
  MapPin,
  Building2,
  Home,
  Layers,
  X,
  ChevronRight,
} from 'lucide-react';
import { formatPKR } from '../utils/formatters';
import { AdMobNativeCard } from '../components/AdMobNativeCard';
import { getNativeAdSlotIndex, shouldShowNativeAdAfterIndex, useRemoteAdMobConfig } from '../services/admobService';
import { MultiSelectFilter } from '../components/MultiSelectFilter';
import { extractFilterOptions, filterProperties } from '../utils/propertyFilters';

interface SearchPropertyViewProps {
  user: User;
  properties: Property[];
  onSelectProperty: (property: Property) => void;
  sponsorAds?: SponsorAd[];
  adsEnabled?: boolean;
  isOnline?: boolean;
  onOpenUpgradeModal?: () => void;
}

export const SearchPropertyView: React.FC<SearchPropertyViewProps> = ({
  user,
  properties,
  onSelectProperty,
  sponsorAds,
  adsEnabled = true,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : true,
  onOpenUpgradeModal,
}) => {
  const remoteAdMobState = useRemoteAdMobConfig();
  const adFrequency = remoteAdMobState.config.native_ad_frequency;

  // Multiple Selection Filter States
  const [selectedSocieties, setSelectedSocieties] = useState<string[]>([]);
  const [societySearchText, setSocietySearchText] = useState('');

  const [selectedBlocks, setSelectedBlocks] = useState<string[]>([]);
  const [blockSearchText, setBlockSearchText] = useState('');

  const [selectedMarlas, setSelectedMarlas] = useState<string[]>([]);
  const [marlaSearchText, setMarlaSearchText] = useState('');

  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [fileSearchText, setFileSearchText] = useState('');

  const [selectedInstallments, setSelectedInstallments] = useState<string[]>([]);
  const [installmentSearchText, setInstallmentSearchText] = useState('');

  // Existing Location / Price / Type / Status filters
  const [townQuery, setTownQuery] = useState('');
  const [phaseQuery, setPhaseQuery] = useState('');
  const [plotNumberQuery, setPlotNumberQuery] = useState('');
  const [propertyTypeFilter, setPropertyTypeFilter] = useState<'All' | 'House' | 'Plot'>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [maxPrice, setMaxPrice] = useState<string>('');

  // Extract dynamic multi-select options with live property counts
  const filterOptions = useMemo(() => extractFilterOptions(properties), [properties]);

  // Execute automatic multi-filter search (no Enter required, deduplicated by property_id)
  const results = useMemo(() => {
    return filterProperties(properties, {
      propertyTypeFilter,
      statusFilter,
      selectedSocieties,
      societySearchText,
      selectedBlocks,
      blockSearchText,
      selectedMarlas,
      marlaSearchText,
      selectedFiles,
      fileSearchText,
      selectedInstallments,
      installmentSearchText,
      townQuery,
      phaseQuery,
      plotNumberQuery,
      maxPrice: maxPrice ? Number(maxPrice) : '',
    });
  }, [
    properties,
    propertyTypeFilter,
    statusFilter,
    selectedSocieties,
    societySearchText,
    selectedBlocks,
    blockSearchText,
    selectedMarlas,
    marlaSearchText,
    selectedFiles,
    fileSearchText,
    selectedInstallments,
    installmentSearchText,
    townQuery,
    phaseQuery,
    plotNumberQuery,
    maxPrice,
  ]);

  const handleClear = () => {
    setSelectedSocieties([]);
    setSocietySearchText('');
    setSelectedBlocks([]);
    setBlockSearchText('');
    setSelectedMarlas([]);
    setMarlaSearchText('');
    setSelectedFiles([]);
    setFileSearchText('');
    setSelectedInstallments([]);
    setInstallmentSearchText('');
    setTownQuery('');
    setPhaseQuery('');
    setPlotNumberQuery('');
    setPropertyTypeFilter('All');
    setStatusFilter('All');
    setMaxPrice('');
  };

  const hasActiveFilters =
    selectedSocieties.length > 0 ||
    societySearchText.trim().length > 0 ||
    selectedBlocks.length > 0 ||
    blockSearchText.trim().length > 0 ||
    selectedMarlas.length > 0 ||
    marlaSearchText.trim().length > 0 ||
    selectedFiles.length > 0 ||
    fileSearchText.trim().length > 0 ||
    selectedInstallments.length > 0 ||
    installmentSearchText.trim().length > 0 ||
    townQuery.trim().length > 0 ||
    phaseQuery.trim().length > 0 ||
    plotNumberQuery.trim().length > 0 ||
    propertyTypeFilter !== 'All' ||
    statusFilter !== 'All' ||
    maxPrice.trim().length > 0;

  return (
    <div className="max-w-6xl mx-auto px-3 sm:px-4 py-4 sm:py-6 pb-28 space-y-4 sm:space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold theme-text-main font-brand">
            Search Properties
          </h1>
          <p className="text-xs theme-text-secondary mt-0.5">
            Search across your private inventory · Employee {user.username}
          </p>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleClear}
            className="flex items-center gap-1 text-xs text-sky-700 dark:text-sky-400 hover:underline font-medium px-2.5 py-1.5 rounded-lg theme-bg-subtle border theme-border"
          >
            <X className="w-3.5 h-3.5" />
            <span>Clear Filters</span>
          </button>
        )}
      </div>

      {/* Advanced Search Form Box */}
      <div className="theme-bg-card border theme-border rounded-2xl p-4 sm:p-5 theme-shadow space-y-4">
        {/* Property Type Filter Bar: All Properties / Houses / Plots */}
        <div className="pb-3 border-b theme-border">
          <label className="block text-[11px] font-semibold theme-text-secondary mb-1.5">
            Property Type Filter
          </label>
          <div className="grid grid-cols-3 gap-2">
            {[
              { value: 'All' as const, label: 'All Properties', icon: Building2 },
              { value: 'House' as const, label: 'Houses', icon: Home },
              { value: 'Plot' as const, label: 'Plots', icon: Layers },
            ].map((opt) => {
              const Icon = opt.icon;
              const isSelected = propertyTypeFilter === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPropertyTypeFilter(opt.value)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 border ${
                    isSelected
                      ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                      : 'theme-bg-subtle theme-text-secondary theme-border hover:theme-text-main'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Multiple Selection Row 1: Societies, Blocks, Marla */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <MultiSelectFilter
            label="Select Multiple Societies"
            placeholder="Type or tap societies (e.g. DHA, Bahria)..."
            options={filterOptions.societies}
            selectedValues={selectedSocieties}
            onChangeSelected={setSelectedSocieties}
            searchText={societySearchText}
            onChangeSearchText={setSocietySearchText}
            accentColor="sky"
            testId="search-filter-societies"
          />

          <MultiSelectFilter
            label="Select Multiple Blocks"
            placeholder="Type or tap blocks (e.g. Block A, Block B)..."
            options={filterOptions.blocks}
            selectedValues={selectedBlocks}
            onChangeSelected={setSelectedBlocks}
            searchText={blockSearchText}
            onChangeSearchText={setBlockSearchText}
            accentColor="amber"
            testId="search-filter-blocks"
          />

          <MultiSelectFilter
            label="Select Multiple Marla"
            placeholder="Type or tap sizes (e.g. 5 Marla, 10 Marla)..."
            options={filterOptions.marlas}
            selectedValues={selectedMarlas}
            onChangeSelected={setSelectedMarlas}
            searchText={marlaSearchText}
            onChangeSearchText={setMarlaSearchText}
            accentColor="emerald"
            testId="search-filter-marla"
          />
        </div>

        {/* Multiple Selection Row 2: Files & Installments + Plot Number */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-1 border-t theme-border">
          <MultiSelectFilter
            label="Select Files"
            placeholder="Type or tap file types (Open, Affidavit...)..."
            options={filterOptions.files}
            selectedValues={selectedFiles}
            onChangeSelected={setSelectedFiles}
            searchText={fileSearchText}
            onChangeSearchText={setFileSearchText}
            accentColor="sky"
            testId="search-filter-files"
          />

          <MultiSelectFilter
            label="Select Installments"
            placeholder="Type or tap payment plans (Monthly, Cash...)..."
            options={filterOptions.installments}
            selectedValues={selectedInstallments}
            onChangeSelected={setSelectedInstallments}
            searchText={installmentSearchText}
            onChangeSearchText={setInstallmentSearchText}
            accentColor="emerald"
            testId="search-filter-installments"
          />

          <div>
            <label className="block text-[11px] font-semibold theme-text-secondary mb-1">
              Plot Number
            </label>
            <input
              type="text"
              value={plotNumberQuery}
              onChange={(e) => setPlotNumberQuery(e.target.value)}
              placeholder="e.g. 125, 42"
              className="w-full px-3 py-2 theme-bg-subtle border theme-border rounded-xl theme-text-main placeholder:text-stone-400 text-xs focus:outline-none focus:border-amber-500 transition min-h-[38px]"
            />
          </div>
        </div>

        {/* Row 3: Phase, City, Max Price, Status Filter */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1 border-t theme-border">
          <div>
            <label className="block text-[11px] font-semibold theme-text-secondary mb-1">
              Phase
            </label>
            <input
              type="text"
              value={phaseQuery}
              onChange={(e) => setPhaseQuery(e.target.value)}
              placeholder="e.g. Phase 2"
              className="w-full px-3 py-2 theme-bg-subtle border theme-border rounded-xl theme-text-main placeholder:text-stone-400 text-xs focus:outline-none focus:border-amber-500 transition min-h-[38px]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold theme-text-secondary mb-1">
              City
            </label>
            <input
              type="text"
              value={townQuery}
              onChange={(e) => setTownQuery(e.target.value)}
              placeholder="e.g. Lahore"
              className="w-full px-3 py-2 theme-bg-subtle border theme-border rounded-xl theme-text-main placeholder:text-stone-400 text-xs focus:outline-none focus:border-amber-500 transition min-h-[38px]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold theme-text-secondary mb-1">
              Maximum Price (PKR)
            </label>
            <input
              type="number"
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="e.g. 10000000"
              className="w-full px-3 py-2 theme-bg-subtle border theme-border rounded-xl theme-text-main placeholder:text-stone-400 text-xs focus:outline-none focus:border-amber-500 transition min-h-[38px]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold theme-text-secondary mb-1">
              Status Filter
            </label>
            <div className="grid grid-cols-4 gap-1">
              {['All', 'Available', 'On Hold', 'Sold'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`py-2 px-1 text-[10px] font-semibold rounded-lg transition border min-h-[38px] ${
                    statusFilter === st
                      ? 'bg-sky-600 dark:bg-sky-500 text-white border-sky-600 font-bold shadow-xs'
                      : 'theme-bg-subtle theme-text-secondary border theme-border hover:theme-text-main'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Sponsor Ad Banner for Free Tier Users (Hidden if PRO or Owner) */}
      {sponsorAds && sponsorAds.length > 0 && !user.is_ad_free && user.role !== 'owner' && adsEnabled !== false && (
        <SponsorAdBanner
          user={user}
          ads={sponsorAds}
          adsEnabled={adsEnabled}
          onOpenUpgradeModal={onOpenUpgradeModal || (() => {})}
          variant="compact"
        />
      )}

      {/* Results Section */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-bold theme-text-main uppercase tracking-wider font-brand">
            Results Found ({results.length})
          </h2>
        </div>

        {results.length === 0 ? (
          <div className="text-center py-12 theme-bg-card rounded-2xl border theme-border p-6 theme-shadow">
            <Building2 className="w-10 h-10 theme-text-tertiary mx-auto mb-2 opacity-50" />
            <p className="text-sm font-semibold theme-text-main">No matching properties</p>
            <p className="text-xs theme-text-secondary mt-1">
              Try clearing some filter criteria to broaden your search results.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {results.map((prop, idx) => {
              const priceInfo = formatPKR(prop.price);
              const hasImages = prop.images && prop.images.length > 0;

              return (
                <React.Fragment key={prop.property_id}>
                  <div
                    onClick={() => onSelectProperty(prop)}
                    className="group theme-bg-card hover:theme-bg-subtle border theme-border hover:border-sky-400 dark:hover:border-sky-600 rounded-2xl overflow-hidden cursor-pointer transition-all duration-200 theme-shadow flex flex-col justify-between"
                  >
                    <div className="relative h-36 w-full bg-stone-200 dark:bg-stone-900 overflow-hidden">
                      {hasImages ? (
                        <img
                          src={prop.images[0].image_url}
                          alt={`${prop.society} Plot ${prop.plot_number}`}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          referrerPolicy="no-referrer"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center theme-bg-subtle theme-text-tertiary">
                          <Building2 className="w-8 h-8 opacity-30 mb-1" />
                          <span className="text-[10px]">No Image</span>
                        </div>
                      )}

                      <div className="absolute top-2 left-2 flex items-center gap-1.5">
                        <span
                          className={`text-[9px] font-bold font-mono px-2 py-0.5 rounded shadow-xs uppercase tracking-wider ${
                            prop.status === 'Available'
                              ? 'bg-emerald-600 text-white'
                              : prop.status === 'On Hold'
                              ? 'bg-amber-600 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {prop.status === 'Sold' ? 'SOLD' : prop.status}
                        </span>
                        <span
                          className={`text-[9px] font-bold px-2 py-0.5 rounded shadow-xs uppercase tracking-wider ${
                            prop.property_type === 'House'
                              ? 'bg-amber-600 text-white'
                              : prop.property_type === 'Plot'
                              ? 'bg-sky-600 text-white'
                              : 'bg-stone-700/90 text-stone-200'
                          }`}
                        >
                          {prop.property_type || 'Not Set'}
                        </span>
                      </div>

                      <div className="absolute bottom-2 left-2 bg-black/75 backdrop-blur text-white text-[10px] font-bold px-1.5 py-0.5 rounded">
                        {prop.plot_size}
                      </div>
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-1 text-[11px] text-sky-800 dark:text-sky-300 font-semibold">
                          <MapPin className="w-3 h-3 shrink-0" />
                          <span className="truncate">{prop.society}</span>
                        </div>

                        <h3 className="text-sm font-bold theme-text-main mt-0.5 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors">
                          Plot #{prop.plot_number} · {prop.block || prop.phase || 'Main'}
                        </h3>

                        {(prop.file_type || prop.installment_plan) && (
                          <div className="flex flex-wrap items-center gap-1 mt-1.5">
                            {prop.file_type && (
                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-800 dark:text-sky-300 border border-sky-500/30">
                                {prop.file_type}
                              </span>
                            )}
                            {prop.installment_plan && (
                              <span className="text-[9px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
                                {prop.installment_plan}
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="mt-3 pt-2.5 border-t theme-border flex items-center justify-between">
                        <div className="text-sm font-bold theme-text-main font-brand">
                          {priceInfo.short}
                        </div>
                        <ChevronRight className="w-4 h-4 theme-text-tertiary group-hover:text-sky-600 transition-colors" />
                      </div>
                    </div>
                  </div>
                  {shouldShowNativeAdAfterIndex(idx, adFrequency) && (
                    <AdMobNativeCard
                      user={user}
                      slotIndex={getNativeAdSlotIndex(idx, adFrequency)}
                      adsEnabled={adsEnabled}
                      isOnline={isOnline}
                      onOpenUpgradeModal={onOpenUpgradeModal}
                      className="col-span-full"
                    />
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
