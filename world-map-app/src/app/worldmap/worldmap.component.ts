import { Component, ElementRef, OnInit } from '@angular/core';
import { HttpClient, HttpClientModule } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { CountryinfoComponent } from '../countryinfo/countryinfo.component';
import { CountryService } from '../country.service';

@Component({
  selector: 'app-worldmap',
  standalone: true,
  imports: [CommonModule, CountryinfoComponent, HttpClientModule],
  templateUrl: './worldmap.component.html',
  styleUrls: ['./worldmap.component.css']
})
export class WorldmapComponent implements OnInit {

  countryName: string | null = null;
  countryCapital: string | null = null;
  countryRegion: string | null = null;
  countryIncomeLevel: string | null = null;
  countryAdditionalFactOne: string | null = null;
  countryAdditionalFactTwo: string | null = null;
  countryId: string | null = null;
  countryCode: string | null = null;

  constructor(
    private countryService: CountryService,
    private http: HttpClient,
    private el: ElementRef
  ) {}

  ngOnInit(): void {
    // Load the SVG content and inject it into the component
    this.http.get('assets/World-Map.svg', { responseType: 'text' }).subscribe(svgContent => {
      const container = this.el.nativeElement.querySelector('.worldmap-container');
      container.innerHTML = svgContent;
      this.addEventListeners(container);
    });
  }

  private addEventListeners(container: HTMLElement): void {
    const paths = container.querySelectorAll('path');
    paths.forEach((path) => {
      path.addEventListener('mouseenter', (event) => this.onPathHover(event));
    });
  }

  onPathHover(event: Event): void {
    // Clear any previous country's highlight
    const paths = this.el.nativeElement.querySelectorAll('path');
    paths.forEach((path: any) => { path.style.fill = ''; });

    const target = event.target as SVGPathElement;

    // Reset the panel BEFORE fetching. Without this, if either of the two
    // API calls for the new country fails or is slow, the previously hovered
    // country's values (capital, region, income) stay on screen next to the
    // new country's name — e.g. "Japan / Berlin".
    this.resetCountryData();
    this.countryName = target.getAttribute('name');
    this.countryId = target.getAttribute('id');

    if (this.countryId) {
      target.style.fill = '#45cf83';
      this.fetchInfoAboutCountry(this.countryId);
    }
  }

  private resetCountryData(): void {
    this.countryCode = null;
    this.countryCapital = null;
    this.countryRegion = null;
    this.countryIncomeLevel = null;
    this.countryAdditionalFactOne = null;
    this.countryAdditionalFactTwo = null;
  }

  fetchInfoAboutCountry(countryCode: string): void {
    this.countryService.getCountryInfo(countryCode).subscribe({
      next: (data) => {
        // Guard against an unexpected/empty response shape so a parse error
        // can never throw and leave the panel half-updated.
        const allData = data?.[1]?.[0];
        if (!allData) { return; }
        this.countryCode = allData.id ?? null;
        this.countryCapital = allData.capitalCity ?? null;
        this.countryRegion = allData.region?.value ?? null;
        this.countryIncomeLevel = allData.incomeLevel?.value ?? null;
      },
      error: (error) => {
        console.error('Country info fetch failed:', error);
      }
    });

    this.countryService.getAdditionalInfo(countryCode).subscribe({
      next: (data) => {
        const records = data?.[1];
        const latest = records?.find((r: any) => r.value !== null);
        if (latest) {
          this.countryAdditionalFactOne = latest.countryiso3code;
          this.countryAdditionalFactTwo = `${Number(latest.value).toLocaleString()} (${latest.date})`;
        } else {
          this.countryAdditionalFactOne = null;
          this.countryAdditionalFactTwo = 'No data available';
        }
      },
      error: (err) => {
        console.error('Population fetch failed:', err);
        this.countryAdditionalFactTwo = 'Unavailable';
      }
    });
  }
}
