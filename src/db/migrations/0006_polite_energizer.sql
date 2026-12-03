ALTER TABLE "media_assets" ADD COLUMN "is_deleting" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "auth_rate_limits_window_start_idx" ON "auth_rate_limits" USING btree ("window_start");--> statement-breakpoint
CREATE INDEX "contact_duplicate_limits_window_start_idx" ON "contact_duplicate_limits" USING btree ("window_start");--> statement-breakpoint
CREATE INDEX "contact_rate_limits_window_start_idx" ON "contact_rate_limits" USING btree ("window_start");

CREATE OR REPLACE FUNCTION prevent_reference_to_deleting_media()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  media_refs jsonb := '[]'::jsonb;
  public_ids text[] := ARRAY[]::text[];
  source_urls text[] := ARRAY[]::text[];
  extracted_value text;
  locked_asset record;
BEGIN
  IF TG_TABLE_NAME = 'projects' THEN
    media_refs := jsonb_build_array(NEW.thumbnail, NEW.hero_image, NEW.gallery);
  ELSIF TG_TABLE_NAME = 'profile_settings' THEN
    media_refs := jsonb_build_array(NEW.professional_photo);
    source_urls := array_remove(ARRAY[NEW.og_image_url], NULL);
  ELSIF TG_TABLE_NAME = 'educations' THEN
    media_refs := jsonb_build_array(NEW.logo);
  ELSIF TG_TABLE_NAME = 'experiences' THEN
    media_refs := jsonb_build_array(NEW.company_logo);
  ELSIF TG_TABLE_NAME = 'resume_documents' THEN
    media_refs := COALESCE(NEW.versions, '[]'::jsonb);
    public_ids := array_remove(ARRAY[NEW.file_public_id], NULL);
    source_urls := array_remove(ARRAY[NEW.file_url], NULL);
  END IF;

  FOR extracted_value IN
    SELECT value #>> '{}'
    FROM jsonb_path_query(media_refs, '$.**.publicId') AS extracted(value)
  LOOP
    IF extracted_value IS NOT NULL THEN
      public_ids := array_append(public_ids, extracted_value);
    END IF;
  END LOOP;

  FOR extracted_value IN
    SELECT value #>> '{}'
    FROM jsonb_path_query(media_refs, '$.**.src') AS extracted(value)
  LOOP
    IF extracted_value IS NOT NULL THEN
      source_urls := array_append(source_urls, extracted_value);
    END IF;
  END LOOP;

  FOR extracted_value IN
    SELECT value #>> '{}'
    FROM jsonb_path_query(media_refs, '$.**.url') AS extracted(value)
  LOOP
    IF extracted_value IS NOT NULL THEN
      source_urls := array_append(source_urls, extracted_value);
    END IF;
  END LOOP;

  FOR locked_asset IN
    SELECT id, is_deleting
    FROM media_assets
    WHERE public_id = ANY(public_ids) OR secure_url = ANY(source_urls)
    FOR UPDATE
  LOOP
    IF locked_asset.is_deleting THEN
      RAISE EXCEPTION 'Media asset is being deleted and cannot be referenced.'
        USING ERRCODE = '23514';
    END IF;
  END LOOP;

  RETURN NEW;
END;
$$;--> statement-breakpoint

CREATE TRIGGER projects_media_delete_guard
BEFORE INSERT OR UPDATE ON projects
FOR EACH ROW EXECUTE FUNCTION prevent_reference_to_deleting_media();--> statement-breakpoint
CREATE TRIGGER profile_settings_media_delete_guard
BEFORE INSERT OR UPDATE ON profile_settings
FOR EACH ROW EXECUTE FUNCTION prevent_reference_to_deleting_media();--> statement-breakpoint
CREATE TRIGGER educations_media_delete_guard
BEFORE INSERT OR UPDATE ON educations
FOR EACH ROW EXECUTE FUNCTION prevent_reference_to_deleting_media();--> statement-breakpoint
CREATE TRIGGER experiences_media_delete_guard
BEFORE INSERT OR UPDATE ON experiences
FOR EACH ROW EXECUTE FUNCTION prevent_reference_to_deleting_media();--> statement-breakpoint
CREATE TRIGGER resume_documents_media_delete_guard
BEFORE INSERT OR UPDATE ON resume_documents
FOR EACH ROW EXECUTE FUNCTION prevent_reference_to_deleting_media();