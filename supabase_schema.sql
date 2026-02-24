-- 1. PROFILES TABLE (Extends Supabase Auth)
CREATE TABLE profiles (
  id UUID REFERENCES auth.users ON DELETE CASCADE PRIMARY KEY,
  full_name TEXT,
  email TEXT UNIQUE,
  avatar_url TEXT,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 2. GROUPS TABLE
CREATE TABLE groups (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 3. GROUP MEMBERS TABLE (Links users to groups)
CREATE TABLE group_members (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'member', -- 'admin', 'member'
  status TEXT DEFAULT 'invited', -- 'invited', 'joined'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(group_id, profile_id)
);

-- 4. EXPENSES TABLE
CREATE TABLE expenses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
  description TEXT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  date DATE DEFAULT CURRENT_DATE,
  created_by UUID REFERENCES profiles(id),
  paid_by UUID REFERENCES profiles(id), -- NEW: Who actually paid
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. EXPENSE EDITS TABLE (For approval system)
CREATE TABLE expense_edits (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  expense_id UUID REFERENCES expenses(id) ON DELETE CASCADE,
  proposed_by UUID REFERENCES profiles(id),
  description TEXT,
  amount DECIMAL(12,2),
  paid_by UUID REFERENCES profiles(id),
  splits JSONB, -- Proposed splits
  status TEXT DEFAULT 'pending', -- 'pending', 'approved', 'rejected'
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. EXPENSE SPLITS TABLE (Who owes what for each expense)
CREATE TABLE expense_splits (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  expense_id UUID REFERENCES expenses(id) ON DELETE CASCADE,
  profile_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  amount_owed DECIMAL(12,2) NOT NULL,
  is_paid BOOLEAN DEFAULT FALSE
);

-- 7. SETTLEMENTS TABLE (Recording payments)
CREATE TABLE settlements (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  group_id UUID REFERENCES groups(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  receiver_id UUID REFERENCES profiles(id) ON DELETE CASCADE,
  amount DECIMAL(12,2) NOT NULL,
  date TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- ENABLE ROW LEVEL SECURITY (RLS)
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_splits ENABLE ROW LEVEL SECURITY;
ALTER TABLE settlements ENABLE ROW LEVEL SECURITY;
ALTER TABLE expense_edits ENABLE ROW LEVEL SECURITY;

-- SIMPLE POLICIES (Allow all for now to simplify demo, in production these should be strictly limited)
CREATE POLICY "Public profiles are viewable by everyone." ON profiles FOR SELECT USING (true);
CREATE POLICY "Users can update own profile." ON profiles FOR UPDATE USING (auth.uid() = id);

CREATE POLICY "Groups are viewable by members." ON groups FOR SELECT USING (
  EXISTS (SELECT 1 FROM group_members WHERE group_id = groups.id AND profile_id = auth.uid())
);
CREATE POLICY "Any authenticated user can create a group." ON groups FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Members viewable by group members." ON group_members FOR SELECT USING (
  EXISTS (SELECT 1 FROM group_members gm WHERE gm.group_id = group_members.group_id AND gm.profile_id = auth.uid())
);
CREATE POLICY "Authenticated users can join/invite." ON group_members FOR ALL USING (auth.role() = 'authenticated');

CREATE POLICY "Expenses viewable by group members." ON expenses FOR SELECT USING (
  EXISTS (SELECT 1 FROM group_members WHERE group_id = expenses.group_id AND profile_id = auth.uid())
);
CREATE POLICY "Members can add expenses." ON expenses FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM group_members WHERE group_id = expenses.group_id AND profile_id = auth.uid())
);

CREATE POLICY "Splits viewable by group members." ON expense_splits FOR SELECT USING (
  EXISTS (SELECT 1 FROM expenses e JOIN group_members gm ON e.group_id = gm.group_id WHERE e.id = expense_splits.expense_id AND gm.profile_id = auth.uid())
);
CREATE POLICY "Members can add splits." ON expense_splits FOR INSERT WITH CHECK (true);

CREATE POLICY "Settlements viewable by group members." ON settlements FOR SELECT USING (
  EXISTS (SELECT 1 FROM group_members WHERE group_id = settlements.group_id AND profile_id = auth.uid())
);
CREATE POLICY "Members can record settlements." ON settlements FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM group_members WHERE group_id = settlements.group_id AND profile_id = auth.uid())
);

CREATE POLICY "Edits viewable by members." ON expense_edits FOR SELECT USING (
  EXISTS (SELECT 1 FROM expenses e JOIN group_members gm ON e.group_id = gm.group_id WHERE e.id = expense_edits.expense_id AND gm.profile_id = auth.uid())
);
CREATE POLICY "Members can propose edits." ON expense_edits FOR INSERT WITH CHECK (true);
