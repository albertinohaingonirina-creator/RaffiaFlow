import { Directive, ElementRef, HostListener, Input, OnChanges, inject } from '@angular/core';
import { PhotoItem } from '../../core/models/fiche.model';
import { ApiService } from '../../core/services/api.service';

@Directive({
  selector: 'img[appDrivePhoto]',
  standalone: true
})
export class DrivePhotoDirective implements OnChanges {
  private readonly el = inject(ElementRef<HTMLImageElement>);
  private readonly api = inject(ApiService);
  private static readonly memoryCache = new Map<string, string>();

  @Input('appDrivePhoto') photo: PhotoItem | null | undefined;
  private attempt = 0;

  ngOnChanges(): void {
    this.attempt = 0;
    const id = this.photo?.id;
    if (!id) return;

    const memHit = DrivePhotoDirective.memoryCache.get(id);
    if (memHit) {
      this.el.nativeElement.src = memHit;
      return;
    }

    try {
      const localHit = localStorage.getItem('raffiaflow_img_' + id);
      if (localHit) {
        DrivePhotoDirective.memoryCache.set(id, localHit);
        this.el.nativeElement.src = localHit;
      }
    } catch {}
  }

  @HostListener('error')
  async onImageError(): Promise<void> {
    const id = this.photo?.id;
    if (!id || id.startsWith('demo-')) {
      this.el.nativeElement.src = 'https://placehold.co/200x200/EEF0FF/2B32D2?text=RF';
      return;
    }

    if (this.attempt === 0) {
      this.attempt = 1;
      const cdnUrl = `https://lh3.googleusercontent.com/d/${id}=w1000`;
      if (this.el.nativeElement.src !== cdnUrl) {
        this.el.nativeElement.src = cdnUrl;
        return;
      }
    }

    if (this.attempt <= 1) {
      this.attempt = 2;
      try {
        const res = await this.api.call<{ dataUrl: string }>(
          'getPhotoDataUrl',
          { fileId: id },
          { useCache: true, silent: true }
        );
        if (res?.dataUrl) {
          DrivePhotoDirective.memoryCache.set(id, res.dataUrl);
          try {
            localStorage.setItem('raffiaflow_img_' + id, res.dataUrl);
          } catch {}
          this.el.nativeElement.src = res.dataUrl;
          return;
        }
      } catch {}
    }

    this.attempt = 3;
    this.el.nativeElement.src = 'https://placehold.co/200x200/EEF0FF/2B32D2?text=RF';
  }
}