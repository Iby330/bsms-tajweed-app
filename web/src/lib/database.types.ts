export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.15"
  }
  public: {
    Tables: {
      answers: {
        Row: {
          auto_marks: number | null
          auto_rubric: Json | null
          final_marks: number | null
          id: string
          question_id: string
          response: Json
          submission_id: string
          teacher_comment: string | null
        }
        Insert: {
          auto_marks?: number | null
          auto_rubric?: Json | null
          final_marks?: number | null
          id?: string
          question_id: string
          response: Json
          submission_id: string
          teacher_comment?: string | null
        }
        Update: {
          auto_marks?: number | null
          auto_rubric?: Json | null
          final_marks?: number | null
          id?: string
          question_id?: string
          response?: Json
          submission_id?: string
          teacher_comment?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "answers_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answers_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      application_notes: {
        Row: {
          application_id: string
          author_id: string | null
          body: string
          created_at: string
          id: string
        }
        Insert: {
          application_id: string
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
        }
        Update: {
          application_id?: string
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "application_notes_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "application_notes_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      applications: {
        Row: {
          arabic_reading: string
          assessed_level: string | null
          class_id: string | null
          confirmation_sent_at: string | null
          created_at: string
          email: string
          enrolled_before: boolean
          fee_pence: number
          fee_settled: boolean
          first_name: string
          heard_from: string
          id: string
          login_sent_at: string | null
          memorised: string
          motivation: string
          notes: string | null
          paid_confirmed: boolean
          phone: string
          profile_id: string | null
          read_ayah_from: number | null
          read_ayah_to: number | null
          read_surah: number | null
          reviewed_at: string | null
          reviewed_by: string | null
          section: Database["public"]["Enums"]["section_t"]
          status: Database["public"]["Enums"]["application_status_t"]
          surname: string
          tajweed_level: string
          university: string
          waitlist: boolean
          year_of_study: string
        }
        Insert: {
          arabic_reading: string
          assessed_level?: string | null
          class_id?: string | null
          confirmation_sent_at?: string | null
          created_at?: string
          email: string
          enrolled_before: boolean
          fee_pence: number
          fee_settled?: boolean
          first_name: string
          heard_from: string
          id?: string
          login_sent_at?: string | null
          memorised: string
          motivation: string
          notes?: string | null
          paid_confirmed?: boolean
          phone: string
          profile_id?: string | null
          read_ayah_from?: number | null
          read_ayah_to?: number | null
          read_surah?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          section: Database["public"]["Enums"]["section_t"]
          status?: Database["public"]["Enums"]["application_status_t"]
          surname: string
          tajweed_level: string
          university: string
          waitlist?: boolean
          year_of_study: string
        }
        Update: {
          arabic_reading?: string
          assessed_level?: string | null
          class_id?: string | null
          confirmation_sent_at?: string | null
          created_at?: string
          email?: string
          enrolled_before?: boolean
          fee_pence?: number
          fee_settled?: boolean
          first_name?: string
          heard_from?: string
          id?: string
          login_sent_at?: string | null
          memorised?: string
          motivation?: string
          notes?: string | null
          paid_confirmed?: boolean
          phone?: string
          profile_id?: string | null
          read_ayah_from?: number | null
          read_ayah_to?: number | null
          read_surah?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          section?: Database["public"]["Enums"]["section_t"]
          status?: Database["public"]["Enums"]["application_status_t"]
          surname?: string
          tajweed_level?: string
          university?: string
          waitlist?: boolean
          year_of_study?: string
        }
        Relationships: [
          {
            foreignKeyName: "applications_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "applications_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      attendance: {
        Row: {
          absence_reason: string | null
          class_id: string
          id: string
          late: boolean
          present: boolean
          recorded_by: string | null
          session_date: string
          session_type: Database["public"]["Enums"]["session_t"]
          strike_id: string | null
          student_id: string
        }
        Insert: {
          absence_reason?: string | null
          class_id: string
          id?: string
          late?: boolean
          present: boolean
          recorded_by?: string | null
          session_date: string
          session_type: Database["public"]["Enums"]["session_t"]
          strike_id?: string | null
          student_id: string
        }
        Update: {
          absence_reason?: string | null
          class_id?: string
          id?: string
          late?: boolean
          present?: boolean
          recorded_by?: string | null
          session_date?: string
          session_type?: Database["public"]["Enums"]["session_t"]
          strike_id?: string | null
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "attendance_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_strike_id_fkey"
            columns: ["strike_id"]
            isOneToOne: false
            referencedRelation: "strikes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attendance_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      class_added_items: {
        Row: {
          added_at: string
          added_by: string | null
          class_id: string
          course_id: string
          ordinal: number
          term_id: number
          week_number: number
        }
        Insert: {
          added_at?: string
          added_by?: string | null
          class_id: string
          course_id: string
          ordinal: number
          term_id: number
          week_number: number
        }
        Update: {
          added_at?: string
          added_by?: string | null
          class_id?: string
          course_id?: string
          ordinal?: number
          term_id?: number
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_added_items_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_added_items_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_added_items_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      class_course_items: {
        Row: {
          class_id: string
          course_id: string
          ordinal: number
          term_id: number | null
          week_number: number
        }
        Insert: {
          class_id: string
          course_id: string
          ordinal: number
          term_id?: number | null
          week_number: number
        }
        Update: {
          class_id?: string
          course_id?: string
          ordinal?: number
          term_id?: number | null
          week_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_course_items_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_course_items_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_course_items_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      class_courses: {
        Row: {
          class_id: string
          course_id: string
          due_days_after_unlock: number | null
          position: number
          term_id: number
        }
        Insert: {
          class_id: string
          course_id: string
          due_days_after_unlock?: number | null
          position?: number
          term_id: number
        }
        Update: {
          class_id?: string
          course_id?: string
          due_days_after_unlock?: number | null
          position?: number
          term_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_courses_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_courses_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_courses_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      class_homework_holds: {
        Row: {
          class_id: string
          course_id: string
          from_ordinal: number
        }
        Insert: {
          class_id: string
          course_id: string
          from_ordinal?: number
        }
        Update: {
          class_id?: string
          course_id?: string
          from_ordinal?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_homework_holds_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_homework_holds_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      class_item_dates: {
        Row: {
          class_id: string
          course_id: string
          due_at: string | null
          held: boolean | null
          opens_at: string | null
          ordinal: number
          set_at: string
          set_by: string | null
        }
        Insert: {
          class_id: string
          course_id: string
          due_at?: string | null
          held?: boolean | null
          opens_at?: string | null
          ordinal: number
          set_at?: string
          set_by?: string | null
        }
        Update: {
          class_id?: string
          course_id?: string
          due_at?: string | null
          held?: boolean | null
          opens_at?: string | null
          ordinal?: number
          set_at?: string
          set_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "class_item_dates_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_item_dates_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_item_dates_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      class_resources: {
        Row: {
          class_id: string
          course_id: string
          position: number
        }
        Insert: {
          class_id: string
          course_id: string
          position?: number
        }
        Update: {
          class_id?: string
          course_id?: string
          position?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_resources_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_resources_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
        ]
      }
      class_exam_totals: {
        Row: {
          class_id: string
          out_of: number
          term_id: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          class_id: string
          out_of: number
          term_id: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          class_id?: string
          out_of?: number
          term_id?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "class_exam_totals_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_exam_totals_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          due_time: string | null
          due_weekday: number | null
          due_weeks_after: number
          id: string
          name: string
          open_time: string | null
          open_weekday: number | null
          section: Database["public"]["Enums"]["section_t"]
          teacher_id: string | null
        }
        Insert: {
          due_time?: string | null
          due_weekday?: number | null
          due_weeks_after?: number
          id?: string
          name: string
          open_time?: string | null
          open_weekday?: number | null
          section: Database["public"]["Enums"]["section_t"]
          teacher_id?: string | null
        }
        Update: {
          due_time?: string | null
          due_weekday?: number | null
          due_weeks_after?: number
          id?: string
          name?: string
          open_time?: string | null
          open_weekday?: number | null
          section?: Database["public"]["Enums"]["section_t"]
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "classes_teacher_fk"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      courses: {
        Row: {
          id: string
          key: string
          label: string
          position: number
        }
        Insert: {
          id?: string
          key: string
          label: string
          position?: number
        }
        Update: {
          id?: string
          key?: string
          label?: string
          position?: number
        }
        Relationships: []
      }
      deposit_entries: {
        Row: {
          application_id: string | null
          created_at: string
          full_name: string
          id: string
          notes: string | null
          season_id: number
          section: Database["public"]["Enums"]["section_t"]
          still_in: boolean
          student_id: string | null
          term1_strikes: number
          term2_strikes: number
          term3_strikes: number
        }
        Insert: {
          application_id?: string | null
          created_at?: string
          full_name: string
          id?: string
          notes?: string | null
          season_id: number
          section: Database["public"]["Enums"]["section_t"]
          still_in?: boolean
          student_id?: string | null
          term1_strikes?: number
          term2_strikes?: number
          term3_strikes?: number
        }
        Update: {
          application_id?: string | null
          created_at?: string
          full_name?: string
          id?: string
          notes?: string | null
          season_id?: number
          section?: Database["public"]["Enums"]["section_t"]
          still_in?: boolean
          student_id?: string | null
          term1_strikes?: number
          term2_strikes?: number
          term3_strikes?: number
        }
        Relationships: [
          {
            foreignKeyName: "deposit_entries_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "applications"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_entries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_entries_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "v_season_finance"
            referencedColumns: ["season_id"]
          },
          {
            foreignKeyName: "deposit_entries_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      deposit_payments: {
        Row: {
          amount: number
          created_at: string
          entry_id: string
          id: string
          kind: string
          note: string | null
          paid_on: string
          recorded_by: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          entry_id: string
          id?: string
          kind?: string
          note?: string | null
          paid_on?: string
          recorded_by?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          entry_id?: string
          id?: string
          kind?: string
          note?: string | null
          paid_on?: string
          recorded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "deposit_payments_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "deposit_entries"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "deposit_payments_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "v_deposit_entry_totals"
            referencedColumns: ["entry_id"]
          },
          {
            foreignKeyName: "deposit_payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_bank_questions: {
        Row: {
          answer: string | null
          archived: boolean
          created_at: string
          created_by: string | null
          id: string
          import_key: string | null
          kind: string
          marks: number | null
          options: Json | null
          prompt: string
          prompt_images: string[]
          prompt_quran: Json | null
          review_note: string | null
          review_status: string
          select_many: boolean
          sources: Json
          topic_id: string
          used_in: string[]
        }
        Insert: {
          answer?: string | null
          archived?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          import_key?: string | null
          kind: string
          marks?: number | null
          options?: Json | null
          prompt: string
          prompt_images?: string[]
          prompt_quran?: Json | null
          review_note?: string | null
          review_status?: string
          select_many?: boolean
          sources?: Json
          topic_id: string
          used_in?: string[]
        }
        Update: {
          answer?: string | null
          archived?: boolean
          created_at?: string
          created_by?: string | null
          id?: string
          import_key?: string | null
          kind?: string
          marks?: number | null
          options?: Json | null
          prompt?: string
          prompt_images?: string[]
          prompt_quran?: Json | null
          review_note?: string | null
          review_status?: string
          select_many?: boolean
          sources?: Json
          topic_id?: string
          used_in?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "exam_bank_questions_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_bank_questions_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "exam_bank_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_bank_topics: {
        Row: {
          id: string
          parent_id: string | null
          position: number
          title: string
        }
        Insert: {
          id: string
          parent_id?: string | null
          position: number
          title: string
        }
        Update: {
          id?: string
          parent_id?: string | null
          position?: number
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_bank_topics_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "exam_bank_topics"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_paper_items: {
        Row: {
          answer: string | null
          answer_lines: number
          bank_question_id: string | null
          id: string
          kind: string
          marks: number
          options: Json | null
          paper_id: string
          position: number
          prompt: string
          prompt_images: string[]
          prompt_quran: Json | null
          section_id: string
          select_many: boolean
        }
        Insert: {
          answer?: string | null
          answer_lines?: number
          bank_question_id?: string | null
          id?: string
          kind: string
          marks?: number
          options?: Json | null
          paper_id: string
          position: number
          prompt: string
          prompt_images?: string[]
          prompt_quran?: Json | null
          section_id: string
          select_many?: boolean
        }
        Update: {
          answer?: string | null
          answer_lines?: number
          bank_question_id?: string | null
          id?: string
          kind?: string
          marks?: number
          options?: Json | null
          paper_id?: string
          position?: number
          prompt?: string
          prompt_images?: string[]
          prompt_quran?: Json | null
          section_id?: string
          select_many?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "exam_paper_items_bank_question_id_fkey"
            columns: ["bank_question_id"]
            isOneToOne: false
            referencedRelation: "exam_bank_questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_paper_items_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_paper_items_section_id_fkey"
            columns: ["section_id"]
            isOneToOne: false
            referencedRelation: "exam_paper_sections"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_paper_sections: {
        Row: {
          id: string
          kind: string
          paper_id: string
          position: number
          practical: Json | null
          title: string
        }
        Insert: {
          id?: string
          kind?: string
          paper_id: string
          position: number
          practical?: Json | null
          title: string
        }
        Update: {
          id?: string
          kind?: string
          paper_id?: string
          position?: number
          practical?: Json | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_paper_sections_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_paper_presence: {
        Row: {
          paper_id: string
          profile_id: string
          seen_at: string
        }
        Insert: {
          paper_id: string
          profile_id: string
          seen_at?: string
        }
        Update: {
          paper_id?: string
          profile_id?: string
          seen_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_paper_presence_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_paper_presence_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_papers: {
        Row: {
          code: string
          created_at: string
          date_label: string
          duration_label: string
          finalised_at: string | null
          id: string
          name: string
          notes: string[]
          owner_id: string
          published_at: string | null
          season: string
          shared: boolean
          status: string
          title: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          code?: string
          created_at?: string
          date_label?: string
          duration_label?: string
          finalised_at?: string | null
          id?: string
          name?: string
          notes?: string[]
          owner_id: string
          published_at?: string | null
          season?: string
          shared?: boolean
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          date_label?: string
          duration_label?: string
          finalised_at?: string | null
          id?: string
          name?: string
          notes?: string[]
          owner_id?: string
          published_at?: string | null
          season?: string
          shared?: boolean
          status?: string
          title?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_papers_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_papers_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_scores: {
        Row: {
          entered_at: string | null
          entered_by: string | null
          out_of: number | null
          score: number
          student_id: string
          term_id: number
        }
        Insert: {
          entered_at?: string | null
          entered_by?: string | null
          out_of?: number | null
          score: number
          student_id: string
          term_id: number
        }
        Update: {
          entered_at?: string | null
          entered_by?: string | null
          out_of?: number | null
          score?: number
          student_id?: string
          term_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "exam_scores_entered_by_fkey"
            columns: ["entered_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_scores_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_scores_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_sitting_candidates: {
        Row: {
          active_page: string | null
          answers: Json
          created_at: string
          id: string
          last_seen_at: string | null
          marks: Json
          name: string
          sitting_id: string
          started_at: string | null
          submitted_at: string | null
          token: string
          user_agent: string | null
        }
        Insert: {
          active_page?: string | null
          answers?: Json
          created_at?: string
          id?: string
          last_seen_at?: string | null
          marks?: Json
          name: string
          sitting_id: string
          started_at?: string | null
          submitted_at?: string | null
          token: string
          user_agent?: string | null
        }
        Update: {
          active_page?: string | null
          answers?: Json
          created_at?: string
          id?: string
          last_seen_at?: string | null
          marks?: Json
          name?: string
          sitting_id?: string
          started_at?: string | null
          submitted_at?: string | null
          token?: string
          user_agent?: string | null
        }
        Relationships: [
        ]
      }
      exam_sitting_events: {
        Row: {
          candidate_id: string
          client_at: string
          data: Json
          id: number
          item_id: string | null
          received_at: string
          seq: number
          type: string
        }
        Insert: {
          candidate_id: string
          client_at: string
          data?: Json
          id?: never
          item_id?: string | null
          received_at?: string
          seq: number
          type: string
        }
        Update: {
          candidate_id?: string
          client_at?: string
          data?: Json
          id?: never
          item_id?: string | null
          received_at?: string
          seq?: number
          type?: string
        }
        Relationships: [
        ]
      }
      exam_sittings: {
        Row: {
          closed_at: string | null
          created_at: string
          created_by: string
          id: string
          opens_at: string | null
          paper_id: string | null
          released_at: string | null
          snapshot: Json
          title: string
          updated_at: string
        }
        Insert: {
          closed_at?: string | null
          created_at?: string
          created_by: string
          id?: string
          opens_at?: string | null
          paper_id?: string | null
          released_at?: string | null
          snapshot: Json
          title: string
          updated_at?: string
        }
        Update: {
          closed_at?: string | null
          created_at?: string
          created_by?: string
          id?: string
          opens_at?: string | null
          paper_id?: string | null
          released_at?: string | null
          snapshot?: Json
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_sittings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_sittings_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "v_student_class_exam_max"
            referencedColumns: ["student_id"]
          },
          {
            foreignKeyName: "exam_sittings_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          category: string
          created_at: string
          description: string
          id: string
          incurred_on: string
          note: string | null
          paid_by: string | null
          paid_by_name: string | null
          reimbursed: boolean
          season_id: number
        }
        Insert: {
          amount: number
          category?: string
          created_at?: string
          description: string
          id?: string
          incurred_on?: string
          note?: string | null
          paid_by?: string | null
          paid_by_name?: string | null
          reimbursed?: boolean
          season_id: number
        }
        Update: {
          amount?: number
          category?: string
          created_at?: string
          description?: string
          id?: string
          incurred_on?: string
          note?: string | null
          paid_by?: string | null
          paid_by_name?: string | null
          reimbursed?: boolean
          season_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "expenses_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "v_season_finance"
            referencedColumns: ["season_id"]
          },
        ]
      }
      finance_audit: {
        Row: {
          action: string
          actor_id: string | null
          after: Json | null
          at: string
          before: Json | null
          id: number
          row_id: string
          table_name: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          id?: never
          row_id: string
          table_name: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          after?: Json | null
          at?: string
          before?: Json | null
          id?: never
          row_id?: string
          table_name?: string
        }
        Relationships: []
      }
      hifz_profiles: {
        Row: {
          is_custom: boolean
          start_surah: number
          student_id: string
          target_count: number
        }
        Insert: {
          is_custom?: boolean
          start_surah?: number
          student_id: string
          target_count: number
        }
        Update: {
          is_custom?: boolean
          start_surah?: number
          student_id?: string
          target_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "hifz_profiles_start_surah_fkey"
            columns: ["start_surah"]
            isOneToOne: false
            referencedRelation: "surahs"
            referencedColumns: ["number"]
          },
          {
            foreignKeyName: "hifz_profiles_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hifz_records: {
        Row: {
          marked_by: string | null
          passed_at: string
          session_id: string | null
          student_id: string
          surah_number: number
          teacher_comment: string | null
        }
        Insert: {
          marked_by?: string | null
          passed_at?: string
          session_id?: string | null
          student_id: string
          surah_number: number
          teacher_comment?: string | null
        }
        Update: {
          marked_by?: string | null
          passed_at?: string
          session_id?: string | null
          student_id?: string
          surah_number?: number
          teacher_comment?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "hifz_records_marked_by_fkey"
            columns: ["marked_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hifz_records_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "revision_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hifz_records_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "hifz_records_surah_number_fkey"
            columns: ["surah_number"]
            isOneToOne: false
            referencedRelation: "surahs"
            referencedColumns: ["number"]
          },
        ]
      }
      homework_extensions: {
        Row: {
          due_at: string
          granted_at: string
          granted_by: string | null
          homework_id: string
          student_id: string
        }
        Insert: {
          due_at: string
          granted_at?: string
          granted_by?: string | null
          homework_id: string
          student_id: string
        }
        Update: {
          due_at?: string
          granted_at?: string
          granted_by?: string | null
          homework_id?: string
          student_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "homework_extensions_granted_by_fkey"
            columns: ["granted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "homework_extensions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "homework_extensions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "v_hw_pct"
            referencedColumns: ["homework_id"]
          },
          {
            foreignKeyName: "homework_extensions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "v_hw_pct_all"
            referencedColumns: ["homework_id"]
          },
          {
            foreignKeyName: "homework_extensions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      homeworks: {
        Row: {
          course_id: string | null
          due_at: string | null
          id: string
          is_graded: boolean
          number: number
          ordinal: number | null
          series: Database["public"]["Enums"]["series_t"]
          title: string
          total_marks: number
          week_id: string
        }
        Insert: {
          course_id?: string | null
          due_at?: string | null
          id?: string
          is_graded?: boolean
          number: number
          ordinal?: number | null
          series?: Database["public"]["Enums"]["series_t"]
          title: string
          total_marks: number
          week_id: string
        }
        Update: {
          course_id?: string | null
          due_at?: string | null
          id?: string
          is_graded?: boolean
          number?: number
          ordinal?: number | null
          series?: Database["public"]["Enums"]["series_t"]
          title?: string
          total_marks?: number
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "homeworks_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "homeworks_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      lesson_watches: {
        Row: {
          lesson_id: string
          student_id: string
          watched_at: string | null
        }
        Insert: {
          lesson_id: string
          student_id: string
          watched_at?: string | null
        }
        Update: {
          lesson_id?: string
          student_id?: string
          watched_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lesson_watches_lesson_id_fkey"
            columns: ["lesson_id"]
            isOneToOne: false
            referencedRelation: "lessons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lesson_watches_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      lessons: {
        Row: {
          course_id: string | null
          id: string
          ordinal: number | null
          position: number
          series: Database["public"]["Enums"]["series_t"]
          title: string
          week_id: string
          youtube_id: string | null
        }
        Insert: {
          course_id?: string | null
          id?: string
          ordinal?: number | null
          position?: number
          series: Database["public"]["Enums"]["series_t"]
          title: string
          week_id: string
          youtube_id?: string | null
        }
        Update: {
          course_id?: string | null
          id?: string
          ordinal?: number | null
          position?: number
          series?: Database["public"]["Enums"]["series_t"]
          title?: string
          week_id?: string
          youtube_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lessons_course_id_fkey"
            columns: ["course_id"]
            isOneToOne: false
            referencedRelation: "courses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lessons_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      murajaah_checkpoints: {
        Row: {
          at_ms: number
          created_at: string
          id: string
          kind: string
          label: string
          ord: number
          session_id: string
        }
        Insert: {
          at_ms: number
          created_at?: string
          id?: string
          kind: string
          label: string
          ord: number
          session_id: string
        }
        Update: {
          at_ms?: number
          created_at?: string
          id?: string
          kind?: string
          label?: string
          ord?: number
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "murajaah_checkpoints_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "murajaah_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      murajaah_marks: {
        Row: {
          at_ms: number
          ayah_number: number | null
          category: string | null
          created_at: string
          id: string
          session_id: string
          surah_number: number | null
          word_position: number | null
        }
        Insert: {
          at_ms: number
          ayah_number?: number | null
          category?: string | null
          created_at?: string
          id?: string
          session_id: string
          surah_number?: number | null
          word_position?: number | null
        }
        Update: {
          at_ms?: number
          ayah_number?: number | null
          category?: string | null
          created_at?: string
          id?: string
          session_id?: string
          surah_number?: number | null
          word_position?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "murajaah_marks_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "murajaah_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      murajaah_sessions: {
        Row: {
          band_minutes: Json
          class_id: string
          created_at: string
          elapsed_ms: number
          finished_at: string | null
          hizb_eq: number
          id: string
          listener_id: string
          mistake_limit: number
          note: string | null
          portion_kind: string
          portion_label: string
          portion_ns: number[]
          reciter_id: string
          running_since: string | null
          submitted_at: string | null
          timer_started_at: string | null
        }
        Insert: {
          band_minutes: Json
          class_id: string
          created_at?: string
          elapsed_ms?: number
          finished_at?: string | null
          hizb_eq: number
          id?: string
          listener_id: string
          mistake_limit: number
          note?: string | null
          portion_kind: string
          portion_label: string
          portion_ns: number[]
          reciter_id: string
          running_since?: string | null
          submitted_at?: string | null
          timer_started_at?: string | null
        }
        Update: {
          band_minutes?: Json
          class_id?: string
          created_at?: string
          elapsed_ms?: number
          finished_at?: string | null
          hizb_eq?: number
          id?: string
          listener_id?: string
          mistake_limit?: number
          note?: string | null
          portion_kind?: string
          portion_label?: string
          portion_ns?: number[]
          reciter_id?: string
          running_since?: string | null
          submitted_at?: string | null
          timer_started_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "murajaah_sessions_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "murajaah_sessions_listener_id_fkey"
            columns: ["listener_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "murajaah_sessions_reciter_id_fkey"
            columns: ["reciter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      murajaah_target_overrides: {
        Row: {
          class_id: string
          limit_hizb: number | null
          limit_juz: number | null
          limit_surah10: number | null
          note: string | null
          student_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          class_id: string
          limit_hizb?: number | null
          limit_juz?: number | null
          limit_surah10?: number | null
          note?: string | null
          student_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          class_id?: string
          limit_hizb?: number | null
          limit_juz?: number | null
          limit_surah10?: number | null
          note?: string | null
          student_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "murajaah_target_overrides_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "murajaah_target_overrides_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "murajaah_target_overrides_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      murajaah_targets: {
        Row: {
          acceptable_min: number
          class_id: string
          good_min: number
          ideal_min: number
          limit_hizb: number
          limit_juz: number
          limit_surah10: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          acceptable_min?: number
          class_id: string
          good_min?: number
          ideal_min?: number
          limit_hizb?: number
          limit_juz?: number
          limit_surah10?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          acceptable_min?: number
          class_id?: string
          good_min?: number
          ideal_min?: number
          limit_hizb?: number
          limit_juz?: number
          limit_surah10?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "murajaah_targets_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: true
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "murajaah_targets_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          class_id: string | null
          created_at: string | null
          full_name: string
          hidden_from_students: boolean
          id: string
          is_active: boolean
          is_admin: boolean
          login_id: string | null
          role: Database["public"]["Enums"]["user_role"]
          section: Database["public"]["Enums"]["section_t"]
          setup_complete: boolean
          unlock_all: boolean
        }
        Insert: {
          avatar_url?: string | null
          class_id?: string | null
          created_at?: string | null
          full_name: string
          hidden_from_students?: boolean
          id: string
          is_active?: boolean
          is_admin?: boolean
          login_id?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          section: Database["public"]["Enums"]["section_t"]
          setup_complete?: boolean
          unlock_all?: boolean
        }
        Update: {
          avatar_url?: string | null
          class_id?: string | null
          created_at?: string | null
          full_name?: string
          hidden_from_students?: boolean
          id?: string
          is_active?: boolean
          is_admin?: boolean
          login_id?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          section?: Database["public"]["Enums"]["section_t"]
          setup_complete?: boolean
          unlock_all?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "profiles_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      questions: {
        Row: {
          homework_id: string
          id: string
          is_bonus: boolean
          is_task: boolean
          media: Json | null
          needs_key: boolean
          options: Json | null
          points: number
          position: number
          prompt: string
          qtype: Database["public"]["Enums"]["qtype_t"]
          rubric: Json | null
          scoring: Database["public"]["Enums"]["scoring_t"]
        }
        Insert: {
          homework_id: string
          id?: string
          is_bonus?: boolean
          is_task?: boolean
          media?: Json | null
          needs_key?: boolean
          options?: Json | null
          points?: number
          position: number
          prompt: string
          qtype: Database["public"]["Enums"]["qtype_t"]
          rubric?: Json | null
          scoring?: Database["public"]["Enums"]["scoring_t"]
        }
        Update: {
          homework_id?: string
          id?: string
          is_bonus?: boolean
          is_task?: boolean
          media?: Json | null
          needs_key?: boolean
          options?: Json | null
          points?: number
          position?: number
          prompt?: string
          qtype?: Database["public"]["Enums"]["qtype_t"]
          rubric?: Json | null
          scoring?: Database["public"]["Enums"]["scoring_t"]
        }
        Relationships: [
          {
            foreignKeyName: "questions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "questions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "v_hw_pct"
            referencedColumns: ["homework_id"]
          },
          {
            foreignKeyName: "questions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "v_hw_pct_all"
            referencedColumns: ["homework_id"]
          },
        ]
      }
      quran_words: {
        Row: {
          ayah_number: number
          code_v1: string | null
          code_v2: string | null
          is_end: boolean
          line_number: number
          page_number: number
          surah_number: number
          text_uthmani: string
          word_position: number
        }
        Insert: {
          ayah_number: number
          code_v1?: string | null
          code_v2?: string | null
          is_end?: boolean
          line_number: number
          page_number: number
          surah_number: number
          text_uthmani: string
          word_position: number
        }
        Update: {
          ayah_number?: number
          code_v1?: string | null
          code_v2?: string | null
          is_end?: boolean
          line_number?: number
          page_number?: number
          surah_number?: number
          text_uthmani?: string
          word_position?: number
        }
        Relationships: []
      }
      revision_mistakes: {
        Row: {
          ayah_number: number
          category: string
          created_at: string
          detail: string | null
          id: string
          note: string | null
          session_id: string
          surah_number: number
          word_position: number | null
        }
        Insert: {
          ayah_number: number
          category: string
          created_at?: string
          detail?: string | null
          id?: string
          note?: string | null
          session_id: string
          surah_number: number
          word_position?: number | null
        }
        Update: {
          ayah_number?: number
          category?: string
          created_at?: string
          detail?: string | null
          id?: string
          note?: string | null
          session_id?: string
          surah_number?: number
          word_position?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "revision_mistakes_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "revision_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      revision_pairs: {
        Row: {
          active: boolean
          assigned_at: string
          assigned_by: string | null
          id: string
          student_a: string
          student_b: string
        }
        Insert: {
          active?: boolean
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          student_a: string
          student_b: string
        }
        Update: {
          active?: boolean
          assigned_at?: string
          assigned_by?: string | null
          id?: string
          student_a?: string
          student_b?: string
        }
        Relationships: [
          {
            foreignKeyName: "revision_pairs_assigned_by_fkey"
            columns: ["assigned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revision_pairs_student_a_fkey"
            columns: ["student_a"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revision_pairs_student_b_fkey"
            columns: ["student_b"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      revision_sessions: {
        Row: {
          counts_as_result: boolean
          flags: string[]
          id: string
          kind: string
          overall_note: string | null
          reciter_id: string
          reviewer_id: string
          started_at: string
          submitted_at: string | null
          surah_number: number | null
          to_surah_number: number | null
        }
        Insert: {
          counts_as_result?: boolean
          flags?: string[]
          id?: string
          kind?: string
          overall_note?: string | null
          reciter_id: string
          reviewer_id: string
          started_at?: string
          submitted_at?: string | null
          surah_number?: number | null
          to_surah_number?: number | null
        }
        Update: {
          counts_as_result?: boolean
          flags?: string[]
          id?: string
          kind?: string
          overall_note?: string | null
          reciter_id?: string
          reviewer_id?: string
          started_at?: string
          submitted_at?: string | null
          surah_number?: number | null
          to_surah_number?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "revision_sessions_reciter_id_fkey"
            columns: ["reciter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revision_sessions_reviewer_id_fkey"
            columns: ["reviewer_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "revision_sessions_surah_number_fkey"
            columns: ["surah_number"]
            isOneToOne: false
            referencedRelation: "surahs"
            referencedColumns: ["number"]
          },
          {
            foreignKeyName: "revision_sessions_to_surah_number_fkey"
            columns: ["to_surah_number"]
            isOneToOne: false
            referencedRelation: "surahs"
            referencedColumns: ["number"]
          },
        ]
      }
      schema_migrations: {
        Row: {
          applied_at: string
          filename: string
        }
        Insert: {
          applied_at?: string
          filename: string
        }
        Update: {
          applied_at?: string
          filename?: string
        }
        Relationships: []
      }
      seasons: {
        Row: {
          created_at: string
          deposit_amount: number
          ends_on: string
          id: number
          is_current: boolean
          label: string
          opening_balance: number
          starts_on: string
        }
        Insert: {
          created_at?: string
          deposit_amount?: number
          ends_on: string
          id?: never
          is_current?: boolean
          label: string
          opening_balance?: number
          starts_on: string
        }
        Update: {
          created_at?: string
          deposit_amount?: number
          ends_on?: string
          id?: never
          is_current?: boolean
          label?: string
          opening_balance?: number
          starts_on?: string
        }
        Relationships: []
      }
      section_weeks: {
        Row: {
          due_at: string
          section: Database["public"]["Enums"]["section_t"]
          unlock_at: string
          week_id: string
        }
        Insert: {
          due_at: string
          section: Database["public"]["Enums"]["section_t"]
          unlock_at: string
          week_id: string
        }
        Update: {
          due_at?: string
          section?: Database["public"]["Enums"]["section_t"]
          unlock_at?: string
          week_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "section_weeks_week_id_fkey"
            columns: ["week_id"]
            isOneToOne: false
            referencedRelation: "weeks"
            referencedColumns: ["id"]
          },
        ]
      }
      strikes: {
        Row: {
          emailed_at: string | null
          id: string
          issued_at: string | null
          issued_by: string
          note: string | null
          reason: Database["public"]["Enums"]["strike_reason"]
          student_id: string
          term_id: number
        }
        Insert: {
          emailed_at?: string | null
          id?: string
          issued_at?: string | null
          issued_by: string
          note?: string | null
          reason: Database["public"]["Enums"]["strike_reason"]
          student_id: string
          term_id: number
        }
        Update: {
          emailed_at?: string | null
          id?: string
          issued_at?: string | null
          issued_by?: string
          note?: string | null
          reason?: Database["public"]["Enums"]["strike_reason"]
          student_id?: string
          term_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "strikes_issued_by_fkey"
            columns: ["issued_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "strikes_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "strikes_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      submission_attempts: {
        Row: {
          answers: Json
          approved_at: string | null
          approved_by: string | null
          attempt: number
          cap_lifted: boolean
          capped: boolean
          homework_id: string
          id: string
          is_late: boolean
          pct: number | null
          student_id: string
          submission_id: string
          submitted_at: string | null
          superseded_at: string
          voice_notes: Json
        }
        Insert: {
          answers?: Json
          approved_at?: string | null
          approved_by?: string | null
          attempt: number
          cap_lifted?: boolean
          capped?: boolean
          homework_id: string
          id?: string
          is_late?: boolean
          pct?: number | null
          student_id: string
          submission_id: string
          submitted_at?: string | null
          superseded_at?: string
          voice_notes?: Json
        }
        Update: {
          answers?: Json
          approved_at?: string | null
          approved_by?: string | null
          attempt?: number
          cap_lifted?: boolean
          capped?: boolean
          homework_id?: string
          id?: string
          is_late?: boolean
          pct?: number | null
          student_id?: string
          submission_id?: string
          submitted_at?: string | null
          superseded_at?: string
          voice_notes?: Json
        }
        Relationships: [
          {
            foreignKeyName: "submission_attempts_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submission_attempts_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submission_attempts_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "v_hw_pct"
            referencedColumns: ["homework_id"]
          },
          {
            foreignKeyName: "submission_attempts_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "v_hw_pct_all"
            referencedColumns: ["homework_id"]
          },
          {
            foreignKeyName: "submission_attempts_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submission_attempts_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      submissions: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          attempt: number
          homework_id: string
          id: string
          imported_marks: number | null
          is_late: boolean
          previous_pct: number | null
          status: Database["public"]["Enums"]["sub_status"]
          student_id: string
          submitted_at: string | null
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          attempt?: number
          homework_id: string
          id?: string
          imported_marks?: number | null
          is_late?: boolean
          previous_pct?: number | null
          status?: Database["public"]["Enums"]["sub_status"]
          student_id: string
          submitted_at?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          attempt?: number
          homework_id?: string
          id?: string
          imported_marks?: number | null
          is_late?: boolean
          previous_pct?: number | null
          status?: Database["public"]["Enums"]["sub_status"]
          student_id?: string
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "submissions_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "homeworks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "v_hw_pct"
            referencedColumns: ["homework_id"]
          },
          {
            foreignKeyName: "submissions_homework_id_fkey"
            columns: ["homework_id"]
            isOneToOne: false
            referencedRelation: "v_hw_pct_all"
            referencedColumns: ["homework_id"]
          },
          {
            foreignKeyName: "submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      surahs: {
        Row: {
          name_ar: string
          name_en: string
          number: number
          order_index: number
        }
        Insert: {
          name_ar: string
          name_en: string
          number: number
          order_index: number
        }
        Update: {
          name_ar?: string
          name_en?: string
          number?: number
          order_index?: number
        }
        Relationships: []
      }
      terms: {
        Row: {
          ends_on: string
          exam_max: number
          id: number
          number: number | null
          season_id: number | null
          starts_on: string
        }
        Insert: {
          ends_on: string
          exam_max: number
          id: number
          number?: number | null
          season_id?: number | null
          starts_on: string
        }
        Update: {
          ends_on?: string
          exam_max?: number
          id?: number
          number?: number | null
          season_id?: number | null
          starts_on?: string
        }
        Relationships: [
          {
            foreignKeyName: "terms_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "seasons"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "terms_season_id_fkey"
            columns: ["season_id"]
            isOneToOne: false
            referencedRelation: "v_season_finance"
            referencedColumns: ["season_id"]
          },
        ]
      }
      voice_notes: {
        Row: {
          duration_s: number | null
          id: string
          question_id: string
          storage_path: string
          submission_id: string
        }
        Insert: {
          duration_s?: number | null
          id?: string
          question_id: string
          storage_path: string
          submission_id: string
        }
        Update: {
          duration_s?: number | null
          id?: string
          question_id?: string
          storage_path?: string
          submission_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "voice_notes_question_id_fkey"
            columns: ["question_id"]
            isOneToOne: false
            referencedRelation: "questions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "voice_notes_submission_id_fkey"
            columns: ["submission_id"]
            isOneToOne: false
            referencedRelation: "submissions"
            referencedColumns: ["id"]
          },
        ]
      }
      weeks: {
        Row: {
          due_at: string | null
          id: string
          number: number
          term_id: number
          unlock_at: string
        }
        Insert: {
          due_at?: string | null
          id?: string
          number: number
          term_id: number
          unlock_at: string
        }
        Update: {
          due_at?: string | null
          id?: string
          number?: number
          term_id?: number
          unlock_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "weeks_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_deposit_entry_totals: {
        Row: {
          entry_id: string | null
          first_amount: number | null
          payment_count: number | null
          re_entries: number | null
          total: number | null
        }
        Relationships: []
      }
      v_eoy: {
        Row: {
          eoy_pct: number | null
          student_id: string | null
        }
        Relationships: [
          {
            foreignKeyName: "submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_hifz_progress: {
        Row: {
          passed: number | null
          pct: number | null
          start_surah: number | null
          student_id: string | null
          target_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hifz_profiles_start_surah_fkey"
            columns: ["start_surah"]
            isOneToOne: false
            referencedRelation: "surahs"
            referencedColumns: ["number"]
          },
          {
            foreignKeyName: "hifz_profiles_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_hifz_progress_all: {
        Row: {
          pct: number | null
          student_id: string | null
          target_count: number | null
        }
        Relationships: [
          {
            foreignKeyName: "hifz_profiles_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      v_hw_pct: {
        Row: {
          homework_id: string | null
          number: number | null
          pct: number | null
          student_id: string | null
          term_id: number | null
        }
        Relationships: [
          {
            foreignKeyName: "submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weeks_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      v_hw_pct_all: {
        Row: {
          homework_id: string | null
          number: number | null
          pct: number | null
          student_id: string | null
          term_id: number | null
        }
        Relationships: [
          {
            foreignKeyName: "submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weeks_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      v_lb_class: {
        Row: {
          class_name: string | null
          pct: number | null
          rank: number | null
          section: Database["public"]["Enums"]["section_t"] | null
        }
        Relationships: []
      }
      v_lb_hifz_class: {
        Row: {
          class_name: string | null
          pct: number | null
          rank: number | null
          section: Database["public"]["Enums"]["section_t"] | null
        }
        Relationships: []
      }
      v_lb_hifz_class_all: {
        Row: {
          class_name: string | null
          pct: number | null
          rank: number | null
          section: Database["public"]["Enums"]["section_t"] | null
        }
        Relationships: []
      }
      v_lb_hifz_individual: {
        Row: {
          class_name: string | null
          class_rank: number | null
          full_name: string | null
          pct: number | null
          rank: number | null
        }
        Relationships: []
      }
      v_lb_individual: {
        Row: {
          class_name: string | null
          class_rank: number | null
          full_name: string | null
          pct: number | null
          rank: number | null
        }
        Relationships: []
      }
      v_lb_individual_all: {
        Row: {
          class_name: string | null
          full_name: string | null
          pct: number | null
          rank: number | null
          section: Database["public"]["Enums"]["section_t"] | null
        }
        Relationships: []
      }
      v_season_finance: {
        Row: {
          costs: number | null
          deposits: number | null
          gross_income: number | null
          label: string | null
          left_over: number | null
          opening_balance: number | null
          season_id: number | null
        }
        Relationships: []
      }
      v_surah_page_spans: {
        Row: {
          pages: number | null
          surah_number: number | null
        }
        Relationships: []
      }
      v_student_class_exam_max: {
        Row: {
          out_of: number | null
          student_id: string | null
          term_id: number | null
        }
        Relationships: []
      }
      v_term_pct: {
        Row: {
          student_id: string | null
          term_id: number | null
          term_pct: number | null
        }
        Relationships: [
          {
            foreignKeyName: "submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weeks_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
      v_termly_avg: {
        Row: {
          hw_avg: number | null
          student_id: string | null
          term_id: number | null
        }
        Relationships: [
          {
            foreignKeyName: "submissions_student_id_fkey"
            columns: ["student_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "weeks_term_id_fkey"
            columns: ["term_id"]
            isOneToOne: false
            referencedRelation: "terms"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      acting_id: { Args: never; Returns: string }
      answer_on_paper: {
        Args: { q_id: string; sub_id: string }
        Returns: boolean
      }
      apply_deposit_strike_delta: {
        Args: { p_delta: number; p_student: string; p_term: number }
        Returns: undefined
      }
      can_listen_freely: {
        Args: { p_reciter: string; p_reviewer: string }
        Returns: boolean
      }
      can_see_content: {
        Args: { p_course: string; p_ordinal: number; p_week: string }
        Returns: boolean
      }
      class_item_calendar_due_at: {
        Args: { p_class: string; p_course: string; p_ordinal: number }
        Returns: string
      }
      class_item_calendar_unlock_at: {
        Args: { p_class: string; p_course: string; p_ordinal: number }
        Returns: string
      }
      class_item_due_at: {
        Args: { p_class: string; p_course: string; p_ordinal: number }
        Returns: string
      }
      class_item_held: {
        Args: { p_class: string; p_course: string; p_ordinal: number }
        Returns: boolean
      }
      class_item_unlock_at: {
        Args: { p_class: string; p_course: string; p_ordinal: number }
        Returns: string
      }
      class_item_week: {
        Args: { p_class: string; p_course: string; p_ordinal: number }
        Returns: {
          term_id: number
          week_number: number
        }[]
      }
      class_rule_unlock_at: {
        Args: { p_class: string; p_course: string; p_ordinal: number }
        Returns: string
      }
      class_student: {
        Args: { p_class: string; p_profile: string }
        Returns: boolean
      }
      clear_late_for_class: { Args: { p_class: string }; Returns: number }
      clear_late_for_class_ids: { Args: { p_class: string }; Returns: string[] }
      exam_paper_set_final: {
        Args: { p_final: boolean; p_paper: string }
        Returns: string
      }
      exam_sitting_save: {
        Args: { p_answers: Json; p_candidate: string }
        Returns: undefined
      }
      exam_sitting_set_mark: {
        Args: { p_candidate: string; p_item: string; p_marks: number | null }
        Returns: string | null
      }
      get_homework_for_student: { Args: { hw_id: string }; Returns: Json }
      homework_due_for: {
        Args: { p_hw: string; p_student: string }
        Returns: string
      }
      homework_held: {
        Args: { p_course: string; p_ordinal: number }
        Returns: boolean
      }
      is_admin: { Args: never; Returns: boolean }
      is_resource_course: { Args: { p_course: string }; Returns: boolean }
      is_student_write: { Args: never; Returns: boolean }
      is_teacher: { Args: never; Returns: boolean }
      murajaah_clock: {
        Args: { p_op: string; p_session: string }
        Returns: {
          elapsed_ms: number
          finished_at: string | null
          running_since: string | null
          server_now: string
          timer_started_at: string | null
        }[]
      }
      murajaah_portion_ok: {
        Args: { p_kind: string; p_ns: number[] }
        Returns: boolean
      }
      murajaah_submit: {
        Args: { p_note: string | null; p_session: string }
        Returns: string
      }
      next_weekday_at: {
        Args: {
          p_after: string
          p_time: string
          p_weekday: number
          p_weeks?: number
        }
        Returns: string
      }
      open_homework_redo: {
        Args: { capped?: boolean; failed_pct: number; sub_id: string }
        Returns: number
      }
      owns_exam_candidate: { Args: { p_candidate: string }; Returns: boolean }
      owns_exam_sitting: { Args: { p_sitting: string }; Returns: boolean }
      owns_exam_paper: { Args: { p_paper: string }; Returns: boolean }
      record_fee_deposit: {
        Args: { a: Database["public"]["Tables"]["applications"]["Row"] }
        Returns: undefined
      }
      remove_fee_deposit: {
        Args: { p_application: string }
        Returns: undefined
      }
      resend_api_key: { Args: never; Returns: string }
      resource_only_for: {
        Args: { p_course: string; p_student: string }
        Returns: boolean
      }
      restore_late: {
        Args: { p_class: string; p_ids: string[] }
        Returns: number
      }
      sees_all_content: { Args: never; Returns: boolean }
      teaches_class: { Args: { p_class: string }; Returns: boolean }
      undo_homework_redo: { Args: { sub_id: string }; Returns: number }
      voice_note_submission: { Args: { object_name: string }; Returns: string }
      voice_note_writable: { Args: { object_name: string }; Returns: boolean }
    }
    Enums: {
      application_status_t:
        | "new"
        | "invited"
        | "assessed"
        | "placed"
        | "declined"
      qtype_t: "mcq" | "checkbox" | "text" | "paragraph" | "grid"
      scoring_t: "exact" | "per_option" | "manual" | "pairs"
      section_t: "brothers" | "sisters" | "demo" | "ustadhs"
      series_t:
        | "tajweed"
        | "umm_al_kitab"
        | "tfp"
        | "seerah"
        | "qaidah"
        | "seerah_reflections"
        | "behind_the_harf"
      session_t: "tajweed" | "hifdh"
      strike_reason: "absence" | "homework" | "conduct"
      sub_status: "draft" | "submitted" | "auto_marked" | "approved"
      user_role: "student" | "teacher"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      application_status_t: [
        "new",
        "invited",
        "assessed",
        "placed",
        "declined",
      ],
      qtype_t: ["mcq", "checkbox", "text", "paragraph", "grid"],
      scoring_t: ["exact", "per_option", "manual", "pairs"],
      section_t: ["brothers", "sisters", "demo", "ustadhs"],
      series_t: [
        "tajweed",
        "umm_al_kitab",
        "tfp",
        "seerah",
        "qaidah",
        "seerah_reflections",
        "behind_the_harf",
      ],
      session_t: ["tajweed", "hifdh"],
      strike_reason: ["absence", "homework", "conduct"],
      sub_status: ["draft", "submitted", "auto_marked", "approved"],
      user_role: ["student", "teacher"],
    },
  },
} as const
